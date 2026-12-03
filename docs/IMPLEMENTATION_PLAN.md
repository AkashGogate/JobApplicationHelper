# Implementation Plan
## Application Automation Engine (AAE) — 28-Day Sprint Roadmap

---

## Sprint Overview

| Sprint | Focus | Days |
|---|---|---|
| **Sprint 1** | Persistent Infrastructure & Repo Layout | 1 – 5 |
| **Sprint 2** | Ingestion Drivers & Deduplication Algorithms | 6 – 12 |
| **Sprint 3** | Claude Endpoint Orchestration & Headless Compiler | 13 – 20 |
| **Sprint 4** | Manifest V3 Extension & HUD Interface | 21 – 28 |

---

## Sprint 1: Persistent Infrastructure & Repo Layout
### Days 1 – 5

### Task 1.1 — Database Infrastructure Deployment

**Action:** Connect to your remote Supabase instance, launch the SQL command editor, and execute the complete production schema script from `docs/BACKEND_SCHEMA.md`. Verify all custom types, indices, tracking tables, and timestamp triggers initialize correctly.

**Definition of Done:** Running `\dt` inside the Supabase SQL editor confirms the successful generation of `jobs_tracker` (including `posted_date`, `role_description`, `cold_email_subject` columns), `digest_queue`, `budget_log`, both enum types, all indices, and the `last_modified` trigger.

---

### Task 1.2 — Environment Variable Encryption Matrix

**Action:** Create your master configuration file at `application-engine/.env` (project root — matches the file tree in TRD §1.1 and the `dotenv.config({ path: path.join(__dirname, '../../.env') })` call in `server.js`) and populate it with all private credentials.

```ini
PORT=3000
LOCAL_HOST_ADAPTER=127.0.0.1
SUPABASE_URL=https://your-project-id.supabase.co
SUPABASE_SERVICE_ROLE_KEY=ey...
ANTHROPIC_API_KEY=sk-ant-api03...
GMAIL_SMTP_AUTHENTICATION_USER=your-account@gmail.com
GMAIL_SMTP_AUTHENTICATION_PASS=your-app-password
GITHUB_PERSONAL_ACCESS_TOKEN=ghp_...
DAILY_BUDGET_DOLLAR_CEILING=1.50
```

**Definition of Done:** A basic connection check script successfully communicates with Supabase and logs active environment states without errors.

---

### Task 1.3 — Data Structure Blueprint Compilation

**Action:** Format the entirety of your professional experience inside `application-engine/vault/master_resume.md`. Required structure (all sections must use H2 headers so Claude can locate them):

```markdown
## Skills
<!-- Group by track: SWE, AI_ML, COMP_BIO, HEALTH_TECH -->

## Experience
<!-- Work history with bullet points -->

## Projects
<!-- Academic and personal projects with tech stacks -->

<!-- AI AGENT CONTEXT: [your notes to Claude on how to handle resume edits] -->
<!-- GENERAL EXPERIENCE: [brief paragraph describing your background] -->
```

Add also your general experience description and AI agent context notes as HTML comments or clearly labeled sections — Claude reads the full file as `{MASTER_RESUME_TEXT}`.

**Definition of Done:** `server.js` starts without throwing on `fs.readFileSync(vault/master_resume.md)` and all four track sections are present.

---

## Sprint 2: Ingestion Drivers & Deduplication Algorithms
### Days 6 – 12

### Task 2.1 — GitHub REST API Engine Implementation

**Action:** Code `src/cloud/ingest_worker.js` as the background ingestion service. Implement ETag header caching for each Tier-1 repository using `vault/configuration_ledger.json`. Exit early on HTTP 304 Not Modified responses.

Also create `.github/workflows/ingest_tier1.yml`:
```yaml
name: Ingest Tier-1
on:
  schedule:
    - cron: '*/30 * * * *'
jobs:
  ingest:
    runs-on: ubuntu-latest
    permissions:
      contents: write   # required for git-auto-commit-action to push ETag updates back to repo
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: '20' }
      - name: Cache Puppeteer browser
        uses: actions/cache@v4
        with:
          path: ~/.cache/puppeteer
          key: puppeteer-${{ runner.os }}-${{ hashFiles('package-lock.json') }}
      - run: npm ci
      - run: node src/cloud/ingest_worker.js
        env:
          SUPABASE_URL: ${{ secrets.SUPABASE_URL }}
          SUPABASE_SERVICE_ROLE_KEY: ${{ secrets.SUPABASE_SERVICE_ROLE_KEY }}
          ANTHROPIC_API_KEY: ${{ secrets.ANTHROPIC_API_KEY }}
          GITHUB_PERSONAL_ACCESS_TOKEN: ${{ secrets.GH_PAT }}
          DAILY_BUDGET_DOLLAR_CEILING: '1.50'
          GMAIL_SMTP_AUTHENTICATION_USER: ${{ secrets.GMAIL_SMTP_AUTHENTICATION_USER }}
          GMAIL_SMTP_AUTHENTICATION_PASS: ${{ secrets.GMAIL_SMTP_AUTHENTICATION_PASS }}
      - uses: stefanzweifel/git-auto-commit-action@v5
        with:
          commit_message: 'chore: update etag cache'
          file_pattern: vault/configuration_ledger.json
```

Also create `.github/workflows/ingest_tier2.yml`:
```yaml
name: Ingest Tier-2
on:
  schedule:
    - cron: '0 */2 * * *'
jobs:
  ingest:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: '20' }
      - name: Cache Puppeteer browser
        uses: actions/cache@v4
        with:
          path: ~/.cache/puppeteer
          key: puppeteer-${{ runner.os }}-${{ hashFiles('package-lock.json') }}
      - run: npm ci
      - run: node src/cloud/ingest_tier2.js
        env:
          SUPABASE_URL: ${{ secrets.SUPABASE_URL }}
          SUPABASE_SERVICE_ROLE_KEY: ${{ secrets.SUPABASE_SERVICE_ROLE_KEY }}
          ANTHROPIC_API_KEY: ${{ secrets.ANTHROPIC_API_KEY }}
          DAILY_BUDGET_DOLLAR_CEILING: '1.50'
          GMAIL_SMTP_AUTHENTICATION_USER: ${{ secrets.GMAIL_SMTP_AUTHENTICATION_USER }}
          GMAIL_SMTP_AUTHENTICATION_PASS: ${{ secrets.GMAIL_SMTP_AUTHENTICATION_PASS }}
      - uses: stefanzweifel/git-auto-commit-action@v5
        with:
          commit_message: 'chore: update tier2 backoff state'
          file_pattern: vault/configuration_ledger.json
```
Note: no `GITHUB_PERSONAL_ACCESS_TOKEN` needed (no GitHub API calls). `git-auto-commit` is required to persist Tier-2 back-off state in `configuration_ledger.json` across runs — without it, the 4-attempt ARCHIVED cap resets on every 2-hour cron run.

Add `permissions: contents: write` to the `ingest` job in this workflow (same as Tier-1).

**Definition of Done:** GitHub Actions workflow runs on schedule, handles HTTP 304 responses without exhausting hourly API rate limits, and commits updated ETags back to repo. For each new Tier-1 row: worker attempts plain `fetch` of `job_url` (with `humanClientSpoofHeaders`) → falls back to Puppeteer headless if < 200 chars returned → writes description to `role_description`. Rows with description = `SCRAPED`; rows where all fetches fail = `SCRAPED_STUB`. At startup, all `PENDING_BUDGET_RESET` rows are reset to `SCRAPED` for automatic reprocessing.

---

### Task 2.2 — Tier-2 Headless HTML Scraper Engine

**Action:** Implement scraping drivers for the two non-repository listing sites (YC, Techstars). Apply the `humanClientSpoofHeaders` configuration array. Implement the exponential back-off state machine for HTTP 429 handling.

> **[VERIFIED]:** Both Tier-2 sites are JavaScript-rendered SPAs — Cheerio returns empty results on both. **Puppeteer is required for all Tier-2 scrapers.** Confirmed URLs and rendering:
> - `https://www.ycombinator.com/internships` — JS-rendered (original `ycombinator.com/jobs` does not list internships)
> - `https://jobs.techstars.com/jobs?q=intern` — JS-rendered (1,478 internship results, no auth required)
>
> **[REMOVED]:** `wellfound.com/jobs?role=internship` was evaluated and dropped. Cloudflare blocks headless browsers at the datacenter IP layer — GitHub Actions runners (AWS) are on Cloudflare's block-list independently of any browser fingerprinting. `puppeteer-extra-plugin-stealth` patches fingerprints but cannot change the runner's IP, making Wellfound unscrapeable from CI.
>
> Use `puppeteer.launch({ headless: true, args: ['--no-sandbox', '--disable-setuid-sandbox'] })` for both sites. Each scraper extracts company name, role title, and job URL from the rendered DOM.
>
> **Techstars cookie banner:** `jobs.techstars.com` renders a cookie consent overlay on first navigation. Dismiss it before extracting listings:
> ```js
> try {
>   await page.waitForSelector('button', { timeout: 3000 });
>   const buttons = await page.$$('button');
>   for (const btn of buttons) {
>     const text = await btn.evaluate(el => el.textContent.trim().toLowerCase());
>     if (text.includes('accept')) { await btn.click(); break; }
>   }
>   await new Promise(r => setTimeout(r, 800));
> } catch (_) { /* no banner — continue */ }
> ```
>
> **YC listing structure:** `ycombinator.com/internships` renders each listing as a row containing company name, role title, salary range, location, and two link targets: a company page (`/companies/{slug}`) and a direct role application URL (`/companies/{slug}/jobs/{id}`). Extract the role application URL (the second `<a>` in each row) as `job_url`.
>
> **Tier-2 description fetch:** After writing each new row to Supabase, visit `job_url` in a new Puppeteer page to fetch the full job description. Set `current_status = 'SCRAPED'` if ≥ 200 chars obtained; `'SCRAPED_STUB'` if both plain-fetch and Puppeteer return < 200 chars. Process sequentially with 150 ms between requests. The browser instance is already open — reuse via `browser.newPage()` rather than launching a new browser per job.

```
Back-off formula: T_sleep = 5000ms × 2^attempt + (Math.random() × 3000ms)
Max attempts: 4 before status → ARCHIVED
```

**Definition of Done:** The execution script extracts plain-text job metadata from all three Tier-2 endpoints without triggering bot-detection filters.

---

### Task 2.3 — Deterministic Normalization Hashing Engine

**Action:** Integrate the `generateDeterministicHash()` function into the ingestion pipeline. Wire it to normalize both company and role fields before any database write. Verify it strips legal suffixes and standardizes title variations into identical MD5 tokens.

**Definition of Done:** Passing inconsistent variations of the same company/role into the function (e.g., `"Stripe, Inc." / "SWE Intern 2027"` vs `"stripe" / "software engineer intern"`) returns the **same hash** every time.

---

## Sprint 3: Claude Endpoint Orchestration & Headless Compiler
### Days 13 – 20

### Task 3.1 — Phase 1 LLM Execution Engine Connectors

**Action:** Build data worker endpoints to process rows with `SCRAPED` status. Wire them to call the Anthropic Claude API using the specified system prompt boundaries, model (`claude-3-5-sonnet-20241022`), and temperature settings per prompt. Add tracking hooks to log input/output token usage costs against the `$1.50` daily ceiling. Cost is tracked in the Supabase `budget_log` table (not a local JSON file — required for GitHub Actions compatibility). After each Claude API call, INSERT a row: `{ prompt_id, input_tokens, output_tokens, cost_usd }`. Before each call, query today's sum and halt if at or above `DAILY_BUDGET_DOLLAR_CEILING`.

```js
const INPUT_RATE  = 3.00  / 1_000_000;  // claude-3-5-sonnet-20241022
const OUTPUT_RATE = 15.00 / 1_000_000;
const cost = (usage.input_tokens * INPUT_RATE) + (usage.output_tokens * OUTPUT_RATE);
```

**Definition of Done:** Ingesting a sample job description file successfully updates the database row with cleanly structured JSON keyword arrays (`extracted_keywords`) and a numeric ATS score (`ats_baseline_score`).

---

### Task 3.2 — Puppeteer Local PDF Engine Setup

**Action:** Construct `src/backend/pdf_compiler.js`. Set it to accept optimized Markdown from Claude, generate a standard Letter-format HTML page layout with print-safe CSS, and render a single-page PDF to `vault/outputs/`.

**Key constraints:**
- PDF format: `Letter` (8.5" × 11")
- Margins: `0.5in` all sides
- Font size floor: `10px` — never below
- Page overflow guard: CSS `overflow: hidden` + bullet pruning logic

**Definition of Done:** The script outputs a clean, single-page PDF without text overlap or multi-page spillover, named using the pattern `{Company}_{RoleSlug}_{YYYYMMDD}_Tailored.pdf` (e.g., `Stripe_SWE-Intern_20260616_Tailored.pdf`). The role slug is derived by replacing spaces with hyphens and stripping special characters. This prevents collision when the same company has two open roles.

---

### Task 3.3 — Daily Status Digest Automated Dispatch

**Action:** Code `src/cloud/digest_sender.js` using Nodemailer. Configure Gmail SMTP transport:

```js
const transporter = nodemailer.createTransport({
  host: 'smtp.gmail.com',
  port: 587,
  secure: false,  // STARTTLS on port 587
  auth: {
    user: process.env.GMAIL_SMTP_AUTHENTICATION_USER,
    pass: process.env.GMAIL_SMTP_AUTHENTICATION_PASS  // Gmail app-specific password, not account password
  }
});
```

Then configure `.github/workflows/digest_sender.yml`:

```yaml
name: Daily Digest
on:
  schedule:
    - cron: '0 13 * * *'  # 13:00 UTC = 8:00 AM CDT
jobs:
  digest:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: '20' }
      - run: npm ci
      - run: node src/cloud/digest_sender.js
        env:
          SUPABASE_URL: ${{ secrets.SUPABASE_URL }}
          SUPABASE_SERVICE_ROLE_KEY: ${{ secrets.SUPABASE_SERVICE_ROLE_KEY }}
          GMAIL_SMTP_AUTHENTICATION_USER: ${{ secrets.GMAIL_SMTP_AUTHENTICATION_USER }}
          GMAIL_SMTP_AUTHENTICATION_PASS: ${{ secrets.GMAIL_SMTP_AUTHENTICATION_PASS }}
```

The script queries `digest_queue WHERE notified_status = FALSE`, dispatches a structured HTML summary email, and marks dispatched rows `notified_status = TRUE`. When running locally for testing, use `node-cron` with `{ timezone: 'America/Chicago' }`.

**Supabase query (join `digest_queue` → `jobs_tracker`):**
```js
const { data: queueRows } = await supabase
  .from('digest_queue')
  .select(`job_id, jobs_tracker (
    company_clean, role_clean, track_focus,
    ats_baseline_score, source_origin, job_url, date_discovered
  )`)
  .eq('notified_status', false);

if (!queueRows?.length) { console.log('No unnotified rows.'); process.exit(0); }
const jobs = queueRows.map(r => r.jobs_tracker);

// Fetch today's spend for email footer
const { data: spendRows } = await supabase
  .from('budget_log')
  .select('cost_usd')
  .eq('date_utc', new Date().toISOString().slice(0, 10));
const dailySpend = spendRows?.reduce((s, r) => s + parseFloat(r.cost_usd), 0) ?? 0;

// Mark as sent
const jobIds = queueRows.map(r => r.job_id);
await supabase.from('digest_queue').update({ notified_status: true }).in('job_id', jobIds);
```

**Email template (inline styles required — most email clients strip `<style>` blocks):**
```js
const dateLabel = new Date().toLocaleDateString('en-US',
  { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'America/Chicago' });

const rows = jobs.map(j => `
  <tr>
    <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0">
      <a href="${j.job_url}" style="color:#3b82f6">${j.company_clean}</a></td>
    <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0">${j.role_clean}</td>
    <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0">${j.track_focus ?? '—'}</td>
    <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;
              color:${j.ats_baseline_score >= 80 ? '#22c55e' :
                     j.ats_baseline_score >= 60 ? '#f59e0b' : '#ef4444'}">
      ${j.ats_baseline_score}%</td>
    <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;font-size:12px;color:#64748b">
      ${j.source_origin}</td>
  </tr>`).join('');

const html = `<html><body style="font-family:system-ui,sans-serif;color:#1e293b;padding:24px">
  <h2 style="border-bottom:2px solid #3b82f6;padding-bottom:8px">AAE Digest — ${dateLabel}</h2>
  <p>${jobs.length} new listing(s) discovered.</p>
  <table style="border-collapse:collapse;width:100%">
    <thead><tr style="background:#1e293b;color:#f1f5f9">
      <th style="padding:8px 12px;text-align:left">Company</th>
      <th style="padding:8px 12px;text-align:left">Role</th>
      <th style="padding:8px 12px;text-align:left">Track</th>
      <th style="padding:8px 12px;text-align:left">ATS</th>
      <th style="padding:8px 12px;text-align:left">Source</th>
    </tr></thead>
    <tbody>${rows}</tbody>
  </table>
  <p style="margin-top:16px;font-size:12px;color:#64748b">
    Budget: $${dailySpend.toFixed(4)} / $${process.env.DAILY_BUDGET_DOLLAR_CEILING} today
  </p>
</body></html>`;

await transporter.sendMail({
  from: process.env.GMAIL_SMTP_AUTHENTICATION_USER,
  to:   process.env.GMAIL_SMTP_AUTHENTICATION_USER,
  subject: `AAE Digest — ${jobs.length} new listing(s) | ${dateLabel}`,
  html
});
```

**Definition of Done:** The service sends a structured update email to your inbox containing all application entries discovered in the prior 24 hours, formatted with company, role, track, and ATS score columns.

---

### Task 3.4 — Personalized Outreach Generator (Prompt 6)

**Action:** Implement `POST /api/generate-outreach` in `server.js`. Load `master_resume.md`, fetch the job row from Supabase (for `role_description`, `company_clean`, `role_clean`), then call Prompt 6 with the recipient details and connection context provided by the user. Parse the returned JSON and write `cold_email_subject`, `cold_email_draft`, and `linkedin_note_draft` back to the `jobs_tracker` row.

Also expose as a standalone CLI script for testing before Sprint 4:

```bash
node src/cloud/generate_outreach.js \
  --job-id <uuid> \
  --recipient-name "Sarah Chen" \
  --recipient-title "Staff Engineer" \
  --connection "Both attended UIUC. Recipient previously at Tempus AI."
```

**Definition of Done:** `POST /api/generate-outreach` returns JSON with `cold_email_subject`, `cold_email_body`, `linkedin_note`, and `personalization_hooks`. Content persists in Supabase. OUTREACH TEXT popup tab renders the post-generation state with COPY buttons for all three fields.

---

## Sprint 4: Manifest V3 Extension & HUD Interface
### Days 21 – 28

### Task 4.1 — Extension DOM Content Injector

**Action:** Structure the browser extension using **Manifest V3** format. Code `content.js` to inject matching rules for the four target ATS URL patterns. Extract job title and organization name from DOM nodes. Compute the normalization token and fire a `GET` request to `localhost:3000/api/check-job`.

**Target URL patterns:**
```json
"matches": [
  "*://*.boards.greenhouse.io/*",
  "*://*.jobs.lever.co/*",
  "*://*.ashbyhq.com/*",
  "*://*.myworkdayjobs.com/*"
]
```

**Definition of Done:** Opening a standard application page on Greenhouse or Lever triggers the extension, captures page variables, and logs matched data to the `localhost:3000` terminal endpoint. `background.js` also re-injects `content.js` on SPA navigation: `chrome.tabs.onUpdated` listener fires `chrome.scripting.executeScript` when the URL changes on a matching host, so navigating between job listings within Greenhouse or Lever without a full page reload still triggers the popup.

---

### Task 4.2 — Localhost Management Application Layer

**Action:** Assemble `popup.html` (`src/extension/popup.html`) and the workspace dashboard (`src/backend/public/workspace.html`) using plain HTML and a responsive CSS Grid layout. Add dedicated execution buttons to manually trigger Phase 2 prompts (Prompt 2 → 4 → 5) on-demand. Implement the tab toggle system using pure CSS class switching.

**Definition of Done:** Clicking workspace action buttons calls the Express backend to sequentially process Prompts 2, 4, and 5, display streamed feedback blocks in the terminal monitor pane, and trigger a Puppeteer PDF compile run.

---

### Task 4.3 — End-to-End System Integration Testing

**Action:** Execute a full end-to-end sandbox test using a mock internship listing:

1. Append a mock listing entry to a tracked Tier-1 source file
2. Confirm the 30-minute cron trigger fires the ingestion worker
3. Verify the deduplication hash writes a new `SCRAPED` row to Supabase
4. Confirm Phase 1 (Prompts 1 + 3) populate `extracted_keywords`, `ats_baseline_score`, and `identified_gaps`
5. Verify the row appears in the morning digest email queue
6. Open the mock job URL in Chrome — confirm the extension popup injects correctly
7. Trigger the compilation run — confirm a clean PDF outputs to `vault/outputs/`
8. Confirm the total token cost for the test run stays within the `$1.50` daily ceiling

**Definition of Done:** The entire pipeline executes cleanly from cloud discovery to local PDF compilation and extension application tracking, within the daily token budget limit, with zero unhandled errors.

---

## Dependency Map

```
Task 1.1 (DB) ──► Task 1.2 (.env) ──► Task 1.3 (vault)
      │
      ▼
Task 2.1 (GitHub ingest) ──┐
Task 2.2 (Web scraper)   ──┼──► Task 2.3 (dedup hash)
                            │         │
                            └─────────┘
                                      │
                                      ▼
                       Task 3.1 (Claude Phase 1)
                                      │
                       Task 3.2 (Puppeteer PDF) ──┐
                       Task 3.3 (Digest cron)   ──┤
                                                   │
                                                   ▼
                                      Task 4.1 (Extension)
                                      Task 4.2 (Dashboard)
                                                   │
                                                   ▼
                                      Task 4.3 (E2E Test)
```
