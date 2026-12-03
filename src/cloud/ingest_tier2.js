const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../../.env') });
const fs = require('fs');
const puppeteer = require('puppeteer');
const cheerio = require('cheerio');
const supabase = require('./db');
const { generateDeterministicHash } = require('./generateHash');
const { checkBudget, sendBudgetAlert, setPendingBudgetReset } = require('./budget');
const { runPhase1 } = require('./phase1');

const LEDGER_PATH = path.join(__dirname, '../../vault/configuration_ledger.json');
const RESUME_PATH = path.join(__dirname, '../../vault/master_resume.md');
const MAX_ATTEMPTS = 4;

const humanClientSpoofHeaders = {
  'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8',
  'Accept-Language': 'en-US,en;q=0.9',
  'Accept-Encoding': 'gzip, deflate, br',
  'Connection': 'keep-alive',
  'Upgrade-Insecure-Requests': '1',
  'Sec-Fetch-Site': 'none',
  'Sec-Fetch-Mode': 'navigate',
  'Sec-Fetch-User': '?1',
  'Sec-Fetch-Dest': 'document',
  'Sec-Ch-Ua': '"Chromium";v="124", "Google Chrome";v="124", "Not-A.Brand";v="99"',
  'Sec-Ch-Ua-Mobile': '?0',
  'Sec-Ch-Ua-Platform': '"macOS"',
};

const sleep = ms => new Promise(r => setTimeout(r, ms));

function backoffMs(attempt) {
  return 5000 * Math.pow(2, attempt) + Math.random() * 3000;
}

async function fetchDescriptionForUrl(browser, jobUrl) {
  try {
    const res = await fetch(jobUrl, { headers: humanClientSpoofHeaders });
    if (res.ok) {
      const $ = cheerio.load(await res.text());
      const text = $('body').text().replace(/\s+/g, ' ').trim();
      if (text.length >= 200) return text;
    }
  } catch (_) {}

  try {
    const page = await browser.newPage();
    await page.goto(jobUrl, { waitUntil: 'networkidle2', timeout: 30000 });
    const text = await page.evaluate(() => document.documentElement.innerText);
    await page.close();
    return text.length >= 200 ? text : null;
  } catch (_) {
    return null;
  }
}

async function scrapeYC(browser) {
  const page = await browser.newPage();
  try {
    await page.goto('https://www.ycombinator.com/internships', { waitUntil: 'networkidle2', timeout: 30000 });

    const listings = await page.evaluate(() => {
      const results = [];
      // Each internship row links to /companies/{slug}/jobs/{id}
      document.querySelectorAll('a[href*="/companies/"][href*="/jobs/"]').forEach(link => {
        const row = link.closest('div, li, tr');
        if (!row) return;
        const lines = row.innerText.split('\n').map(l => l.trim()).filter(Boolean);
        if (lines.length >= 2) {
          results.push({ companyRaw: lines[0], roleRaw: lines[1], jobUrl: link.href });
        }
      });
      // Deduplicate by jobUrl
      return [...new Map(results.map(r => [r.jobUrl, r])).values()];
    });

    return listings;
  } finally {
    await page.close();
  }
}

async function scrapeTechstars(browser) {
  const page = await browser.newPage();
  try {
    await page.goto('https://jobs.techstars.com/jobs?q=intern', { waitUntil: 'networkidle2', timeout: 30000 });

    // Dismiss cookie banner
    try {
      await page.waitForSelector('button', { timeout: 3000 });
      const buttons = await page.$$('button');
      for (const btn of buttons) {
        const text = await btn.evaluate(el => el.textContent.trim().toLowerCase());
        if (text.includes('accept')) { await btn.click(); break; }
      }
      await sleep(800);
    } catch (_) {}

    await page.waitForSelector('[class*="JobCard"], [class*="job-card"], [class*="listing"]', { timeout: 10000 }).catch(() => {});

    const listings = await page.evaluate(() => {
      const results = [];
      const cards = [
        ...document.querySelectorAll('[class*="JobCard"], [class*="job-card"], [class*="listing-item"]')
      ];

      if (cards.length === 0) {
        // Fallback: any link to a job detail page
        document.querySelectorAll('a[href*="/jobs/"]').forEach(link => {
          const container = link.closest('li, [class*="card"], [class*="item"]');
          if (!container) return;
          const lines = container.innerText.split('\n').map(l => l.trim()).filter(Boolean);
          if (lines.length >= 2) results.push({ companyRaw: lines[0], roleRaw: lines[1], jobUrl: link.href });
        });
        return results;
      }

      cards.forEach(card => {
        const link = card.querySelector('a') || card.closest('a');
        const lines = card.innerText.split('\n').map(l => l.trim()).filter(Boolean);
        if (!link || lines.length < 2) return;
        const href = link.getAttribute('href') || '';
        const jobUrl = href.startsWith('http') ? href : `https://jobs.techstars.com${href}`;
        results.push({ companyRaw: lines[0], roleRaw: lines[1], jobUrl });
      });
      return results;
    });

    return listings;
  } finally {
    await page.close();
  }
}

async function processListings(browser, listings, sourceKey, masterResumeText, newJobs) {
  for (const { companyRaw, roleRaw, jobUrl } of listings) {
    try {
      const hash = generateDeterministicHash(companyRaw, roleRaw);
      const { data: exists } = await supabase.from('jobs_tracker')
        .select('id').eq('dedup_hash', hash).maybeSingle();
      if (exists) continue;

      await sleep(150);
      const description = await fetchDescriptionForUrl(browser, jobUrl);
      const status = description ? 'SCRAPED' : 'SCRAPED_STUB';

      const { data: row, error } = await supabase.from('jobs_tracker').insert({
        dedup_hash:       hash,
        company_raw:      companyRaw,
        company_clean:    companyRaw.toLowerCase().replace(/[^a-z0-9 ]/g, '').trim(),
        role_raw:         roleRaw,
        role_clean:       roleRaw.toLowerCase().replace(/[^a-z0-9 ]/g, '').trim(),
        job_url:          jobUrl,
        source_origin:    sourceKey,
        role_description: description,
        current_status:   status,
      }).select('id').single();

      if (!error && row && status === 'SCRAPED') newJobs.push({ id: row.id, description });
    } catch (err) {
      console.error(`[row error] ${companyRaw}:`, err.message);
    }
  }
}

async function main() {
  const ledger = JSON.parse(fs.readFileSync(LEDGER_PATH, 'utf8'));
  const masterResumeText = fs.readFileSync(RESUME_PATH, 'utf8');

  await supabase.from('jobs_tracker')
    .update({ current_status: 'SCRAPED' })
    .eq('current_status', 'PENDING_BUDGET_RESET');
  console.log('[startup] PENDING_BUDGET_RESET → SCRAPED');

  const budget = await checkBudget();
  if (!budget.underCeiling) {
    const count = await setPendingBudgetReset();
    await sendBudgetAlert(budget.spent, count);
    process.exit(0);
  }

  const browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox', '--disable-setuid-sandbox'] });
  const newJobs = [];

  try {
    const sources = [
      { key: 'ycombinator.com/internships', scraper: scrapeYC },
      { key: 'jobs.techstars.com/jobs',     scraper: scrapeTechstars },
    ];

    for (const { key, scraper } of sources) {
      const backoff = ledger.tier2_backoff[key];
      if (Date.now() < backoff.next_retry_epoch_ms) {
        console.log(`[${key}] Skipped (back-off until ${new Date(backoff.next_retry_epoch_ms).toISOString()})`);
        continue;
      }

      try {
        const listings = await scraper(browser);
        console.log(`[${key}] ${listings.length} listings`);
        await processListings(browser, listings, key, masterResumeText, newJobs);
        backoff.attempt = 0;
        backoff.next_retry_epoch_ms = 0;
      } catch (err) {
        if (err.message.includes('429') || err.message.toLowerCase().includes('too many')) {
          backoff.attempt = Math.min(backoff.attempt + 1, MAX_ATTEMPTS);
          backoff.next_retry_epoch_ms = backoff.attempt < MAX_ATTEMPTS
            ? Date.now() + backoffMs(backoff.attempt)
            : 0; // attempts exhausted — reset and let it try again next cycle
          console.warn(`[${key}] 429 back-off attempt ${backoff.attempt}`);
        } else {
          console.error(`[${key}] Error:`, err.message);
        }
      }
    }
  } finally {
    await browser.close();
  }

  // Persist back-off state (workflow commits this via git-auto-commit)
  fs.writeFileSync(LEDGER_PATH, JSON.stringify(ledger, null, 2));

  for (const { id, description } of newJobs) {
    const b = await checkBudget();
    if (!b.underCeiling) {
      const count = await setPendingBudgetReset();
      await sendBudgetAlert(b.spent, count);
      break;
    }
    await runPhase1(id, description, masterResumeText);
  }

  console.log(`[done] ${newJobs.length} new jobs processed`);
}

main().catch(err => { console.error('[fatal]', err); process.exit(1); });
