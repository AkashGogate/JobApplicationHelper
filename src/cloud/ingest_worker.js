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
};

async function fetchGithubMarkdown(repoPath, cachedETag, filePath) {
  const res = await fetch(`https://api.github.com/repos/${repoPath}/contents/${filePath}`, {
    headers: {
      'Authorization': `token ${process.env.GITHUB_PERSONAL_ACCESS_TOKEN}`,
      'Accept': 'application/vnd.github.v3.raw',
      'If-None-Match': cachedETag || '',
      'User-Agent': 'AAE-Automation-Engine-v1',
    },
  });

  if (res.status === 304) {
    console.log(`[304] ${repoPath} unchanged`);
    return { modified: false, data: null, etag: cachedETag };
  }
  if (!res.ok) throw new Error(`HTTP ${res.status} fetching ${repoPath}`);

  return { modified: true, data: await res.text(), etag: res.headers.get('etag') || '' };
}

function parseMarkdownTable(raw, colMap) {
  const lines = raw.split('\n').filter(l => l.trim().startsWith('|') && !l.includes('---'));
  return lines.slice(1).map(line => { // slice(1) skips header row
    const cells = line.split('|').slice(1, -1).map(c => c.trim());
    const companyRaw = (cells[colMap.company] || '').replace(/<[^>]+>/g, '').trim();
    const roleRaw    = (cells[colMap.role]    || '').replace(/<[^>]+>/g, '').trim();
    const jobUrl     = ((cells[colMap.url] || '').match(/href="([^"]+)"/) || [])[1] || '';
    if (!companyRaw || !roleRaw || !jobUrl) return null;
    return { companyRaw, roleRaw, jobUrl };
  }).filter(Boolean);
}

async function fetchDescription(jobUrl) {
  try {
    const res = await fetch(jobUrl, { headers: humanClientSpoofHeaders });
    if (res.ok) {
      const $ = cheerio.load(await res.text());
      const text = $('body').text().replace(/\s+/g, ' ').trim();
      if (text.length >= 200) return text;
    }
  } catch (_) {}

  let browser;
  try {
    browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox', '--disable-setuid-sandbox'] });
    const page = await browser.newPage();
    await page.goto(jobUrl, { waitUntil: 'networkidle2', timeout: 30000 });
    const text = await page.evaluate(() => document.documentElement.innerText);
    return text.length >= 200 ? text : null;
  } catch (_) {
    return null;
  } finally {
    if (browser) await browser.close();
  }
}

async function main() {
  const ledger = JSON.parse(fs.readFileSync(LEDGER_PATH, 'utf8'));
  const masterResumeText = fs.readFileSync(RESUME_PATH, 'utf8');

  // Reset stalled rows from a previous ceiling-hit run
  await supabase.from('jobs_tracker')
    .update({ current_status: 'SCRAPED' })
    .eq('current_status', 'PENDING_BUDGET_RESET');
  console.log('[startup] PENDING_BUDGET_RESET → SCRAPED');

  const budget = await checkBudget();
  if (!budget.underCeiling) {
    const count = await setPendingBudgetReset();
    await sendBudgetAlert(budget.spent, count);
    console.log(`[budget] Ceiling $${budget.ceiling} hit at $${budget.spent.toFixed(4)}. Exiting.`);
    process.exit(0);
  }

  const newJobs = []; // { id, description }

  for (const [repoKey, cfg] of Object.entries(ledger.tier1_sources)) {
    try {
      const { modified, data, etag } = await fetchGithubMarkdown(repoKey, cfg.etag, cfg.file_path);
      if (!modified) continue;
      ledger.tier1_sources[repoKey].etag = etag;

      const rows = parseMarkdownTable(data, cfg.column_map);
      console.log(`[${repoKey}] ${rows.length} rows`);

      for (const { companyRaw, roleRaw, jobUrl } of rows) {
        const hash = generateDeterministicHash(companyRaw, roleRaw);
        const { data: exists } = await supabase.from('jobs_tracker')
          .select('id').eq('dedup_hash', hash).maybeSingle();
        if (exists) continue;

        const description = await fetchDescription(jobUrl);
        const status = description ? 'SCRAPED' : 'SCRAPED_STUB';

        const { data: row, error } = await supabase.from('jobs_tracker').insert({
          dedup_hash:       hash,
          company_raw:      companyRaw,
          company_clean:    companyRaw.toLowerCase().replace(/[^a-z0-9 ]/g, '').trim(),
          role_raw:         roleRaw,
          role_clean:       roleRaw.toLowerCase().replace(/[^a-z0-9 ]/g, '').trim(),
          job_url:          jobUrl,
          source_origin:    repoKey,
          role_description: description,
          current_status:   status,
        }).select('id').single();

        if (!error && row && status === 'SCRAPED') newJobs.push({ id: row.id, description });
      }
    } catch (err) {
      console.error(`[error] ${repoKey}:`, err.message);
    }
  }

  fs.writeFileSync(LEDGER_PATH, JSON.stringify(ledger, null, 2));
  console.log('[ledger] ETags saved');

  for (const { id, description } of newJobs) {
    const b = await checkBudget();
    if (!b.underCeiling) {
      const count = await setPendingBudgetReset();
      await sendBudgetAlert(b.spent, count);
      console.log(`[budget] Ceiling hit mid-run at $${b.spent.toFixed(4)}.`);
      break;
    }
    await runPhase1(id, description, masterResumeText);
  }

  console.log(`[done] ${newJobs.length} new jobs processed`);
}

main().catch(err => { console.error('[fatal]', err); process.exit(1); });
