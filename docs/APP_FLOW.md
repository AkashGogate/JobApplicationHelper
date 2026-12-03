# Application Flow
## Application Automation Engine (AAE)

---

## 1. Automated Cloud Ingestion, Rate Tracker & Cost Safeguard Flow

> **Dual Cron Architecture (GitHub Actions):**
> - `ingest_tier1.yml`: `schedule: '*/30 * * * *'` — Tier-1 GitHub repos every 30 min
> - `ingest_tier2.yml`: `schedule: '0 */2 * * *'` — Tier-2 web endpoints every 120 min
> - `digest_sender.yml`: `schedule: '0 13 * * *'` — Morning digest at 8:00 AM CDT (= 13:00 UTC)
>
> Each workflow runs: `npm ci` then the respective `src/cloud/*.js` script. Supabase credentials passed via GitHub Actions Secrets (`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `ANTHROPIC_API_KEY`, `GITHUB_PERSONAL_ACCESS_TOKEN`). ETag state persists in `vault/configuration_ledger.json`, which the workflow commits back to the repo after each run.

```
[CRON TRIGGER: Runs Every 30 Minutes]
                │
                ▼
Query Supabase budget_log for today's accumulated spend
→ SELECT SUM(cost_usd) FROM budget_log WHERE date_utc = CURRENT_DATE
                │
                ├──► Spend >= $1.50 DAILY CEILING
                │         │
                │         └──► Halt all pipelines
                │              Set pending rows → PENDING_BUDGET_RESET
                │              Dispatch system alert → EXIT
                │
                └──► Spend < $1.50 DAILY CEILING
                          │
                          ▼
            Execute Source Scrape Pipeline
            (ETag Conditional Validation)
                          │
                          ├──► [HTTP 304 Not Modified]
                          │         └──► Exit workflow safely
                          │
                          └──► [HTTP 200 OK — New Row Changes Discovered]
                                    │
                                    ▼
                        Loop Through Row Collections
                        Extract `company_raw` and `role_raw`
                                    │
                                    ▼
                Compute Unique Normalization Deduplication MD5 Token
                                    │
                                    ├──► [Hash matches existing DB record]
                                    │         └──► Discard row
                                    │
                                    └──► [Hash is completely unique]
                                              │
                                              ▼
                                Write new row into Supabase
                                Status = 'SCRAPED'
                                              │
                                              ▼
                                ┌─────────────────────────┐
                                │  PHASE 1 AI PROCESSING  │
                                └─────────────────────────┘
                                              │
                                              ▼
                                Invoke Prompt 1 via Claude SDK
                                → Extract key tool arrays & domain type
                                              │
                                              ▼
                                Invoke Prompt 3 via Claude SDK
                                → Generate baseline ATS score & gaps array
                                              │
                                              ▼
                                Calculate exact token usage cost
                                INSERT row into Supabase budget_log
                                (prompt_id, input_tokens, output_tokens, cost_usd)
                                              │
                                              ▼
                                Update target row in Supabase
                                Append job ID to morning digest ledger table
```

> **Budget ceiling system alert:** When `ingest_worker.js` or `ingest_tier2.js` hits the `$1.50` ceiling, they send a direct nodemailer email immediately — do not wait for `digest_sender.js` (morning cron may be hours away). Requires `GMAIL_SMTP_AUTHENTICATION_USER` and `GMAIL_SMTP_AUTHENTICATION_PASS` in both `ingest_tier1.yml` and `ingest_tier2.yml` (already included in both).
>
> **Subject:** `[AAE ALERT] Daily budget ceiling hit — $1.50 reached`
>
> **Body:** `"AAE halted at $X.XX / $1.50. N rows moved to PENDING_BUDGET_RESET. Budget resets at 00:00 UTC — enrichment resumes automatically on next cron run."`
>
> Send to `GMAIL_SMTP_AUTHENTICATION_USER` (same user sends and receives). This is a fire-and-forget `transporter.sendMail()` call — create a local transporter instance inside `ingest_worker.js` / `ingest_tier2.js` exactly as in `digest_sender.js` (same config, same `nodemailer.createTransport` block).

---

## 2. Browser Extension & Headless Local PDF Generation Flow

```
[Candidate opens browser tab to apply for a position]
                │
                ▼
Target URL matches extension manifest rules
                │
                ▼
content.js injects dynamically into DOM tree
                │
                ▼
Scrape document nodes for Title strings and Organization wrappers
                │
                ▼
Compute Normalization Token via spark-md5 (browser-compatible MD5)
→ Send GET to localhost:3000/api/check-job?hash={dedup_hash}
                │
                ├──► [DB MISS: New listing or untracked application site]
                │         │
                │         └──► Popup renders:
                │              "Target Untracked. Click [Initialize] to
                │               manually ingest text payload."
                │
                └──► [DB HIT: Pre-scraped row matches token]
                          │
                          ▼
                    Popup UI unlocks tabs natively
                    Display pre-computed outreach scripts
                    and ATS keyword arrays inline
                          │
                          ▼
            popup.js fires PATCH /api/jobs/:id
            body: { "status": "REVIEWING" } (fire-and-forget)
                          │
                          ▼
            User clicks "Execute Tailored Generation Run"
            (popup shows loading spinner while Prompts 2→4→5
             + Puppeteer run — can take 30–60 seconds)
                          │
                          ▼
        Express Backend fires Prompt 2 → 4 → 5 sequential chains
                          │
                          ▼
        Claude streams structural Markdown back to Express server
                          │
                          ▼
        Express converts Markdown → HTML template string
        Mounts local styling variables
                          │
                          ▼
        System launches headless Puppeteer browser context
                          │
                          ▼
        `await page.setContent(htmlTemplateString)`
                          │
                          ▼
        `page.pdf({
           path: \`vault/outputs/${company}_${roleSlug}_${yyyymmdd}_Tailored.pdf\`,
           format: 'Letter'
        })`
        (naming pattern: {Company}_{RoleSlug}_{YYYYMMDD}_Tailored.pdf — see IMPL Task 3.2)
                          │
                          ▼
        Trigger local system workspace alert tone
        (Web Notifications API: new Notification('AAE', { body: 'PDF compiled' })
         Requires "notifications" permission in manifest.json)
        Toggle Extension Popup status badge → 'COMPILED'
                          │
                          ▼
        User uploads PDF → Clicks "Confirm Submission"
                          │
                          ▼
        popup.js fires PATCH /api/jobs/:id
        body: { "status": "APPLIED", "date_applied": new Date().toISOString() }
                          │
                          ▼
        Supabase row status → 'APPLIED'
```

---

## 3. Pipeline Status State Machine

```
SCRAPED_STUB ──► [manual ingest via extension] ──────────────────────────────────────┐
                                                                                      │
SCRAPED ──────────────────────────────────────────────────────────────────────────────┼──►  REVIEWING  ──►  COMPILED  ──►  APPLIED
   │
   └──► PENDING_BUDGET_RESET  (auto-requeued to SCRAPED at next cron after 00:00 UTC)
   └──► ARCHIVED  (after 4 consecutive HTTP 429 back-off failures)
```

### Status Definitions

| Status | Trigger |
|---|---|
| `SCRAPED_STUB` | Row written but all job description fetch attempts returned < 200 chars; Phase 1 skipped until manual ingest via extension |
| `SCRAPED` | New unique row written with full description (≥ 200 chars); eligible for Phase 1 AI enrichment |
| `REVIEWING` | User opens job in extension workspace |
| `COMPILED` | PDF successfully output to `vault/outputs/` |
| `APPLIED` | User confirms submission via extension |
| `PENDING_BUDGET_RESET` | Daily $1.50 token ceiling hit |
| `ARCHIVED` | Source returned 4× HTTP 429 back-off failures |
