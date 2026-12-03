# Technical Requirements Document (TRD)
## Application Automation Engine (AAE)

---

## 1. System Engineering Blueprint

### 1.1 Complete System Component Breakdown

The application structure is cleanly divided into a **local runtime framework** and an **external, high-availability data orchestration cloud tier**.

```
application-engine/
├── .env
├── src/
│   ├── cloud/
│   │   ├── db.js                ← shared Supabase client singleton
│   │   ├── generateHash.js      ← shared dedup hash function
│   │   ├── budget.js            ← shared budget guard + alert sender
│   │   ├── phase1.js            ← shared Prompt 1+3 runner (used by both ingest scripts)
│   │   ├── ingest_worker.js
│   │   ├── ingest_tier2.js
│   │   ├── digest_sender.js
│   │   └── generate_outreach.js
│   ├── backend/
│   │   ├── server.js
│   │   ├── pdf_compiler.js
│   │   └── public/
│   │       └── workspace.html
│   └── extension/
│       ├── manifest.json
│       ├── background.js
│       ├── content.js
│       ├── popup.html
│       └── popup.js
└── vault/
    ├── master_resume.md
    ├── configuration_ledger.json
    └── outputs/
```

**`manifest.json` — MV3 Extension Manifest:**

```json
{
  "manifest_version": 3,
  "name": "AAE Application Tracker",
  "version": "1.0.0",
  "description": "Track internship applications and trigger AI compilation runs",
  "permissions": ["storage", "scripting", "activeTab", "tabs", "clipboardWrite", "notifications"],
  "host_permissions": [
    "http://localhost:3000/*",
    "*://*.boards.greenhouse.io/*",
    "*://*.jobs.lever.co/*",
    "*://*.ashbyhq.com/*",
    "*://*.myworkdayjobs.com/*"
  ],
  "background": {
    "service_worker": "background.js"
  },
  "action": {
    "default_popup": "popup.html"
  },
  "content_scripts": [
    {
      "matches": [
        "*://*.boards.greenhouse.io/*",
        "*://*.jobs.lever.co/*",
        "*://*.ashbyhq.com/*",
        "*://*.myworkdayjobs.com/*"
      ],
      "js": ["spark-md5.min.js", "content.js"],
      "run_at": "document_idle"
    }
  ]
}
```

`host_permissions` must include `http://localhost:3000/*` — without it, every `fetch()` call from `content.js` and `popup.js` to the Express backend is silently blocked by the browser (no error prompt, just a failed network request). `"scripting"` and `"tabs"` are required for `chrome.scripting.executeScript` and `chrome.tabs.onUpdated` in `background.js`. `spark-md5.min.js` must be listed before `content.js` in the `js` array — MV3 injects content scripts in array order.

---

**`background.js` — MV3 Service Worker:** Handles `chrome.runtime.onMessage` relay between `content.js` and `popup.js`. On receiving `{ type: 'JOB_FOUND', hash }` from `content.js`, stores the hash and full DB HIT response object in `chrome.storage.local` so `popup.js` can render without an additional network round-trip. Also registers a `chrome.tabs.onUpdated` listener to re-inject `content.js` on client-side URL changes within matching ATS domains — Greenhouse and Lever use SPA routing, so navigating between job listings does not trigger a full page reload and `document_idle` alone would miss those navigations.

```js
// background.js — SPA navigation re-injection
const ATS_HOST_PATTERNS = [
  /boards\.greenhouse\.io/,
  /jobs\.lever\.co/,
  /ashbyhq\.com/,
  /myworkdayjobs\.com/
];

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  // changeInfo.url only present when URL actually changed — skip loading/other events
  if (!changeInfo.url) return;
  const matches = ATS_HOST_PATTERNS.some(re => re.test(changeInfo.url));
  if (!matches) return;
  chrome.scripting.executeScript({
    target: { tabId },
    files: ['content.js']
  });
});
```

---

**`content.js` — ATS DOM Extraction (`src/extension/content.js`):**

Runs at `document_idle` on all four ATS URL patterns. Extracts `company_raw` and `role_raw` from the page, computes the dedup hash, and fires `GET /api/check-job`. Uses `SparkMD5` (bundled as `spark-md5.min.js`, loaded first in `manifest.json`'s `js` array) — not Node's `crypto`.

**DOM extraction — parse `document.title` as primary source (resilient to layout changes across ATS version updates):**

| ATS | `document.title` format | Company fallback |
|---|---|---|
| Greenhouse | `{Role} at {Company} \| Greenhouse` | — |
| Lever | `{Role} - {Company}` | `pathname.split('/')[1]` (slug) |
| Ashby | `{Role} \| {Company}` | `hostname.split('.')[0]` subdomain |
| Workday | `{Role} \| {Company} Careers` | `hostname.split('.')[0]` subdomain |

```js
function extractJobFromPage() {
  const title = document.title;
  const host  = window.location.hostname;
  const path  = window.location.pathname;
  let company = '', role = '';

  if (host.includes('greenhouse.io')) {
    const m = title.match(/^(.+?) at (.+?) \| Greenhouse/i);
    if (m) { role = m[1].trim(); company = m[2].trim(); }
  } else if (host.includes('lever.co')) {
    const m = title.match(/^(.+?) - (.+)$/);
    if (m) { role = m[1].trim(); company = m[2].trim(); }
    if (!company) company = path.split('/')[1] || '';
  } else if (host.includes('ashbyhq.com')) {
    const m = title.match(/^(.+?) \| (.+)$/);
    if (m) { role = m[1].trim(); company = m[2].trim(); }
    if (!company) company = host.split('.')[0];
  } else if (host.includes('myworkdayjobs.com')) {
    const m = title.match(/^(.+?) \| (.+?)( Careers| Jobs)?$/i);
    if (m) { role = m[1].trim(); company = m[2].trim(); }
    if (!company) company = host.split('.')[0];
  }

  // Ultimate fallback: first <h1> for role, hostname subdomain for company
  if (!role)    role    = document.querySelector('h1')?.textContent?.trim() || '';
  if (!company) company = host.split('.')[0];
  return { company, role };
}
```

`content.js` applies the **same normalization pipeline** as `generateDeterministicHash()` (§3) before hashing — `SparkMD5.hash(cleanCompany + ':' + cleanRole)` must produce the same hex string as the Node.js `crypto.createHash('md5')` server-side call. Test parity manually before Sprint 4. If `fetch('http://localhost:3000/api/check-job?hash=...')` fails (server unreachable), render the DB-MISS popup with `"Server offline — run npm start"` instead of the standard "Target Untracked" message.

---

### 1.1b Shared Module Export Reference

All four shared modules live in `src/cloud/`. Import paths from sibling workers: `require('./db')`, `require('./budget')`, etc.

| Module | Export | Signature | Description |
|---|---|---|---|
| `db.js` | `supabase` (default) | `SupabaseClient` | Pre-configured Supabase client singleton. Loads `.env` at require time. |
| `generateHash.js` | `generateDeterministicHash` | `(rawCompany: string, rawRole: string) => string` | Returns 32-char MD5 hex. Throws if either arg is falsy. |
| `budget.js` | `checkBudget` | `() => Promise<{ underCeiling, spent, ceiling }>` | Queries `budget_log` for today's spend. |
| `budget.js` | `getDailySpend` | `() => Promise<number>` | Raw daily spend sum (USD). |
| `budget.js` | `setPendingBudgetReset` | `() => Promise<number>` | Marks all `SCRAPED` rows → `PENDING_BUDGET_RESET`. Returns count. |
| `budget.js` | `sendBudgetAlert` | `(spent: number, affectedCount: number) => Promise<void>` | Sends budget ceiling alert email via Gmail SMTP. |
| `budget.js` | `buildTransporter` | `() => Transporter` | Returns a configured nodemailer transporter (also used by `digest_sender.js`). |
| `phase1.js` | `runPhase1` | `(jobId: string, description: string, masterResumeText: string) => Promise<void>` | Runs Prompt 1 → Prompt 3, updates `jobs_tracker` row, upserts `digest_queue`, logs costs. Catches all errors (does not throw). |

> **Usage in ingest workers:**
> ```js
> const { checkBudget, setPendingBudgetReset, sendBudgetAlert } = require('./budget');
> const { generateDeterministicHash } = require('./generateHash');
> const { runPhase1 } = require('./phase1');
> const supabase = require('./db');
> ```

---

### 1.2 Vault File Schemas

#### `configuration_ledger.json`

Persists per-repo ETag cache and configured file paths for all Tier-1 repos, plus exponential back-off state for Tier-2 scrapers, between GitHub Actions workflow runs. Update `file_path` values after verifying actual listing filenames in each repo during Sprint 1 `[VERIFY]` step.

Path from `src/cloud/ingest_worker.js`: `path.join(__dirname, '../../vault/configuration_ledger.json')`

```json
{
  "tier1_sources": {
    "SimplifyJobs/Summer2026-Internships": { "branch": "dev",  "etag": "", "file_path": "README.md", "column_map": { "company": 0, "role": 1, "url": 3 } },
    "vanshb03/Summer2027-Internships":     { "branch": "dev",  "etag": "", "file_path": "README.md", "column_map": { "company": 0, "role": 1, "url": 3 } },
    "speedyapply/2026-AI-College-Jobs":    { "branch": "main", "etag": "", "file_path": "README.md", "column_map": { "company": 0, "role": 1, "url": 4 } },
    "speedyapply/2026-SWE-College-Jobs":   { "branch": "main", "etag": "", "file_path": "README.md", "column_map": { "company": 0, "role": 1, "url": 4 } }
  },
  "tier2_backoff": {
    "ycombinator.com/internships": { "attempt": 0, "next_retry_epoch_ms": 0 },
    "jobs.techstars.com/jobs": { "attempt": 0, "next_retry_epoch_ms": 0 }
  }
}
```

`column_map` specifies 0-indexed column positions in the parsed markdown table. Verified column orders:
- `SimplifyJobs/Summer2026-Internships`: `Company | Role | Location | Application | Age` → url at index 3
- `vanshb03/Summer2027-Internships`: `Company | Role | Location | Application/Link | Date Posted` → url at index 3
- `speedyapply/2026-AI-College-Jobs`: `Company | Position | Location | Salary | Posting | Age` → url at index 4
- `speedyapply/2026-SWE-College-Jobs`: `Company | Position | Location | Salary | Posting | Age` → url at index 4

**URL extraction:** All repos embed apply links as HTML image-buttons, not plain text. Extract the job URL from the cell HTML: `const jobUrl = cells[col.url].match(/href="([^"]+)"/)?.[1]`. Company names are also wrapped in anchor tags — strip HTML for storage: `cells[col.company].replace(/<[^>]+>/g, '').trim()`. The raw content URL pattern is `https://raw.githubusercontent.com/{repo}/{branch}/{file_path}`. Update repo keys in `configuration_ledger.json` each recruiting cycle when SimplifyJobs publishes a new Summer year repo.

Read/write using `fs.readFileSync` / `fs.writeFileSync` (synchronous, single-process per workflow run). Commit `configuration_ledger.json` to the repo so GitHub Actions can persist state across runs.

**Budget tracking** is handled by the Supabase `budget_log` table (not a local JSON file) since GitHub Actions cannot share filesystem state with the local Mac. See `BACKEND_SCHEMA.md §5` for table DDL.

---

### 1.3 Express Server API Contract (`src/backend/server.js`)

Load `.env` at startup: `require('dotenv').config({ path: path.join(__dirname, '../../.env') })`

All routes listen at `http://localhost:3000`.

#### `GET /api/check-job?hash={dedup_hash}`

Called by `content.js` on every matching ATS page load. Must respond in under 150ms (NFR-2).

**Response — DB HIT (200):**
```json
{
  "found": true,
  "job": {
    "id": "uuid-string",
    "company_clean": "Stripe",
    "role_clean": "Software Engineer Intern",
    "track_focus": "SWE",
    "ats_baseline_score": 89,
    "extracted_keywords": { "tech_stack_required": [], "experience_constraints": {}, "soft_skill_priorities": [], "domain_classification": "SWE" },
    "identified_gaps": ["gRPC", "Redis"],
    "optimization_roadmap": "Swap generic Python networking project for Go systems track from master vault.",
    "current_status": "SCRAPED",
    "source_origin": "SimplifyJobs/Summer2027-Internships",
    "date_discovered": "2026-06-12T14:23:00.000Z",
    "posted_date": null,
    "role_description": "We're looking for a software engineer intern to work on our distributed payment infrastructure...",
    "cold_email_subject": null,
    "cold_email_draft": null,
    "linkedin_note_draft": null
  }
}
```

**Response — DB MISS (200):** `{ "found": false }`

**Response — Budget ceiling active (503):** `{ "error": "BUDGET_CEILING_ACTIVE", "found": false }`

#### `PATCH /api/jobs/:id`

Called by `popup.js` on two triggers:
1. Popup opens and DB HIT found → `{ "status": "REVIEWING" }`
2. User clicks "Confirm Submission" → `{ "status": "APPLIED", "date_applied": "<iso8601>" }`
3. User saves personal notes in SYSTEM SET tab → `{ "customized_markdown": "<text>" }`

**Response (200):** `{ "ok": true }`

#### `POST /api/compile`

Called by the "TRIGGER INTERACTIVE LOCAL COMPILATION RUN" button in the popup.

**Request body:** `{ "job_id": "uuid-string" }`

Sequentially executes Prompt 2 → Prompt 4 → Prompt 5, then triggers Puppeteer PDF compile. Streams progress via SSE (`Content-Type: text/event-stream`).

**SSE event format:**
```
data: {"phase":"prompt2","status":"running","message":"Executing Prompt 2: Bullet Synthesis..."}

data: {"phase":"prompt4","status":"running","message":"Executing Prompt 4: Manager Screen..."}

data: {"phase":"prompt5","status":"running","message":"Executing Prompt 5: Recruiter Triage..."}

data: {"phase":"puppeteer","status":"running","message":"Generating PDF output..."}

data: {"phase":"complete","status":"done","pdf_path":"vault/outputs/Stripe_SWE-Intern_20260616_Tailored.pdf"}

data: {"phase":"error","status":"error","message":"<error text>"}
```

`popup.js` consumes the SSE stream via `fetch` + `ReadableStream` (**not** `EventSource` — `EventSource` is GET-only; `POST /api/compile` requires a POST request):

```js
const res = await fetch('http://localhost:3000/api/compile', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ job_id })
});
const reader = res.body.getReader();
const decoder = new TextDecoder();
while (true) {
  const { done, value } = await reader.read();
  if (done) break;
  const chunks = decoder.decode(value).split('\n\n').filter(Boolean);
  for (const chunk of chunks) {
    if (chunk.startsWith('data:')) {
      const event = JSON.parse(chunk.slice(5).trim());
      // update UI based on event.phase / event.status / event.message
    }
  }
}
```

On `phase: "complete"`, re-enable button and show PDF path. On `phase: "error"`, show message and re-enable button.

**Final response (200):** `{ "ok": true, "pdf_path": "vault/outputs/Stripe_SWE_20260616_Tailored.pdf" }`

---

#### `GET /workspace`

Serves the workspace dashboard. Configure Express static middleware in `server.js`:
```js
app.use(express.static(path.join(__dirname, 'public')));
app.get('/workspace', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'workspace.html'));
});
```
Open `http://localhost:3000/workspace` in any browser.

#### `GET /api/budget`

Called by workspace header to render the 24-hour balance display.

**Response (200):**
```json
{ "daily_spend_usd": 0.34, "ceiling_usd": 1.50, "date_utc": "2026-06-17" }
```

#### `GET /api/jobs`

Called by workspace table view. All query params optional.

**Query params:** `?company=stripe&track=SWE&status=REVIEWING` (case-insensitive; `company` uses partial match on `company_clean`)

**Response (200):**
```json
{
  "jobs": [
    { "id": "...", "company_clean": "Stripe", "role_clean": "...", "track_focus": "SWE", "ats_baseline_score": 89, "source_origin": "SimplifyJobs", "current_status": "REVIEWING", "date_discovered": "..." }
  ],
  "total": 1
}
```

#### `POST /api/generate-outreach`

Called by the OUTREACH TEXT tab Generate button. Runs Prompt 6.

**Request body:**
```json
{
  "job_id": "uuid-string",
  "recipient_name": "Sarah Chen",
  "recipient_title": "Staff Engineer",
  "recipient_profile_text": "optional — paste LinkedIn About section",
  "connection_context": "Both attended UIUC. Recipient previously at Tempus AI (same as candidate's internship)."
}
```

**Response (200):**
```json
{
  "ok": true,
  "cold_email_subject": "UIUC → Stripe: distributed systems thread",
  "cold_email_body": "Hi Sarah, ...",
  "linkedin_note": "Hi Sarah — fellow Illini here...",
  "personalization_hooks": ["Both attended UIUC", "Tempus AI overlap"]
}
```

Saves `cold_email_subject`, `cold_email_draft`, `linkedin_note_draft` to the `jobs_tracker` row via Supabase PATCH.

---

#### `POST /api/ingest-manual`

Called by `content.js` when user clicks "Manually Ingest This Listing" in the DB-MISS popup state. Runs the full Phase 1 pipeline immediately since the Express server is already running locally.

**Request body:**
```json
{
  "raw_text": "full visible DOM text from document.documentElement.innerText",
  "job_url": "https://boards.greenhouse.io/company/jobs/12345"
}
```

**Server flow:**
1. Extract `company_raw` and `role_raw` from `raw_text` (first prominent heading + org name parsed from URL hostname)
2. Run `generateDeterministicHash()` → if row already exists, return it immediately (idempotent)
3. Write initial `SCRAPED` row with `job_url`, `source_origin = 'manual'`, `role_description = raw_text`
4. Check `budget_log` daily spend → if at ceiling, return 503 immediately (row still written)
5. Run Prompt 1 → update `extracted_keywords`, `track_focus`
6. Run Prompt 3 → update `ats_baseline_score`, `identified_gaps`, `optimization_roadmap`
7. INSERT cost rows into `budget_log` for each prompt
8. Return full enriched job object (same shape as DB HIT response)

**Response (200):** Full enriched job object — `popup.js` re-renders in DB-HIT state automatically.

**Response (503):** `{ "error": "BUDGET_CEILING_ACTIVE", "job": { ...stub row... } }` — raw SCRAPED row written but AI fields are null.

---

### 1.4 npm Dependency Manifest

```json
{
  "dependencies": {
    "@anthropic-ai/sdk": "^0.36.0",
    "@supabase/supabase-js": "^2.0.0",
    "cheerio": "^1.0.0",
    "dotenv": "^16.0.0",
    "express": "^4.18.0",
    "node-cron": "^3.0.0",
    "nodemailer": "^6.9.0",
    "puppeteer": "^22.0.0"
  }
}
```

**Extension-only dependency — `spark-md5`:** The `generateDeterministicHash()` function uses `require('crypto')` (Node.js built-in) and runs correctly in `ingest_worker.js`. However, `content.js` runs in the browser and cannot use `require('crypto')`. Bundle `spark-md5` inside the extension (`src/extension/spark-md5.min.js`) and reimplement the same normalization pipeline using `SparkMD5.hash(payloadToSign)`. The output hex string must match the server-side hash exactly.

---

## 2. Politeness Protocols & Anti-Bot Fingerprints

### 2.1 GitHub REST API Execution Policy

To prevent rate limit exhaustion under authenticated developer profile keys, the ingestion engine must construct requests using this exact ETag caching protocol:

```js
async function fetchGithubMarkdown(repoPath, cachedETag = '', filePath = 'README.md') {
  // filePath read from ledger.tier1_sources[repoPath].file_path before calling this function
  const response = await fetch(`https://api.github.com/repos/${repoPath}/contents/${filePath}`, {
    method: 'GET',
    headers: {
      'Authorization': `token ${process.env.GITHUB_PERSONAL_ACCESS_TOKEN}`,
      'Accept': 'application/vnd.github.v3.raw',
      'If-None-Match': cachedETag,
      'User-Agent': 'AAE-Automation-Engine-v1'
    }
  });

  if (response.status === 304) {
    console.log(`[HTTP 304] Resource unmodified for ${repoPath}. Exiting loop safely.`);
    return { modified: false, data: null, etag: cachedETag };
  }

  if (!response.ok) {
    throw new Error(`[HTTP ${response.status}] Failed extraction sequence on path: ${repoPath}`);
  }

  return {
    modified: true,
    data: await response.text(),
    etag: response.headers.get('etag')
  };
}
```

### 2.2 Native Browser Fingerprint Header Signature Matrix

When interacting with Tier-2 endpoints, the framework must spoof connection strings to replicate a human-driven macOS workstation:

```js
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
  'Sec-Ch-Ua-Platform': '"macOS"'
};
```

### 2.3 Strict Linear Scraper Back-off State Machine

If a scrape target throws an **HTTP 429 Too Many Requests**, the ingestion engine must halt, sleep, and resume using this back-off calculation:

$$T_{\text{sleep}} = T_{\text{base}} \times 2^{\text{attempt}} + \text{Math.random()} \times 3000\text{ms}$$

Where $T_{\text{base}} = 5000\text{ms}$ and maximum validation attempts are capped at **4 sequences** before flagging the row status to `ARCHIVED`.

---

## 3. String Normalization & Algorithmic Deduplication Engine

The deduplication subsystem standardizes inputs from erratic markdown string sources into a single consistent pattern, preventing duplicate API tasks from running for identical job listings.

```js
const crypto = require('crypto');

function generateDeterministicHash(rawCompany, rawRole) {
  if (!rawCompany || !rawRole) {
    throw new Error('Deduplication sequence requires non-null string targets.');
  }

  // 1. Company Normalization Pipeline
  let cleanCompany = rawCompany.toLowerCase();
  cleanCompany = cleanCompany.replace(/[\.,\-\_\(\)\/]/g, ' ');
  cleanCompany = cleanCompany.replace(/\b(co|inc|llc|corp|corporation|ltd|limited|labs|technologies|systems|software|solutions)\b/g, '');
  cleanCompany = cleanCompany.replace(/\s+/g, '').trim();

  // 2. Role Normalization Pipeline
  let cleanRole = rawRole.toLowerCase();
  cleanRole = cleanRole.replace(/[\.,\-\_\(\)\/]/g, ' ');
  cleanRole = cleanRole.replace(/\b(swe|software engineer|software developer|programmer|fullstack developer|backend engineer|frontend engineer)\b/g, 'software_engineer');
  cleanRole = cleanRole.replace(/\b(ml|machine learning|deep learning|computer vision|nlp|ai engineer|artificial intelligence)\b/g, 'machine_learning');
  cleanRole = cleanRole.replace(/\b(compbio|computational biology|bioinformatics|genomics|algorithmic genomics)\b/g, 'computational_biology');
  cleanRole = cleanRole.replace(/\b(healthtech|digital health|clinical software|biomedical engineer)\b/g, 'health_tech');
  cleanRole = cleanRole.replace(/\b(intern|internship|co-op|coop|summer|undergrad|graduate|2027|2026|university)\b/g, '');
  cleanRole = cleanRole.replace(/\s+/g, '').trim();

  // 3. MD5 String Serialization
  const payloadToSign = `${cleanCompany}:${cleanRole}`;
  return crypto.createHash('md5').update(payloadToSign).digest('hex');
}
```

> **Browser extension note:** `content.js` must compute the same hash to call `/api/check-job`. `require('crypto')` is Node.js-only and unavailable in the browser. Bundle `spark-md5` inside the extension (`src/extension/spark-md5.min.js`) and call `SparkMD5.hash(payloadToSign)` with the same normalization pipeline above. The hex output is identical.

---

## 4. Claude API Prompt Engineering Blueprint

### 4.1 Immutable Core System Prompt Context

This hidden system prompt is injected as the baseline configuration string across **all** API calls:

```
You are the absolute core intelligence module of the Application Automation Engine (AAE).
Your operation is bound by strict execution safety rules:

1. Ground truth constraint: You must only extract, match, or transform data based on the
   explicit text payloads provided to you.

2. Under no circumstances will you invent historical data, work metrics, corporate timeline
   milestones, frameworks, or specific project outcomes.

3. If a tool requirement exists in a job description that cannot be verified in the user's
   resume, you must explicitly flag it as a missing keyword gap instead of inferring experience.

4. Output formatting rule: When requested to return JSON, respond with raw, parseable JSON
   text structures. Do not add markdown conversational wrappers like ```json ... ``` or
   preface your text with greetings.
```

---

### 4.2 Phase 1 — Automated Processing Prompt Suite

> **`ingest_worker.js` startup requirement:** `actions/checkout@v4` includes `vault/master_resume.md`. Load it once at the top of `ingest_worker.js` — it is passed as `{MASTER_RESUME_TEXT}` to Prompt 3:
> ```js
> const masterResumeText = fs.readFileSync(
>   path.join(__dirname, '../../vault/master_resume.md'), 'utf8'
> );
> ```

> **Startup: reset stalled rows.** Before processing any new rows, run:
> ```js
> await supabase
>   .from('jobs_tracker')
>   .update({ current_status: 'SCRAPED' })
>   .eq('current_status', 'PENDING_BUDGET_RESET');
> ```
> Budget resets at 00:00 UTC; the 00:30 cron run picks up stalled rows automatically with no manual intervention.

> **Tier-1 description fetch.** GitHub markdown tables contain company/role/URL but no job description text. For each newly inserted Tier-1 row, attempt to fetch the full job posting from `job_url`:
>
> 1. **Plain fetch first** — use `humanClientSpoofHeaders`. Extract text with Cheerio: `$('body').text().trim()`.
> 2. **Puppeteer fallback** — if extracted text length < 200 characters (JS-rendered ATS shell), launch Puppeteer headless and capture `page.evaluate(() => document.documentElement.innerText)`. Greenhouse, Lever, and Workday are commonly JS-rendered. GitHub Actions runs on Linux with no display server — always pass `args: ['--no-sandbox', '--disable-setuid-sandbox']`:
> ```js
> const browser = await puppeteer.launch({
>   headless: true,
>   args: ['--no-sandbox', '--disable-setuid-sandbox']
> });
> ```
> Omitting `--no-sandbox` causes Puppeteer to crash silently in CI with no useful error output.
> 3. Store whatever text is obtained in `role_description`.
>
> **Status after fetch:**
> - Obtained ≥ 200 chars → `current_status = 'SCRAPED'` → eligible for Phase 1 enrichment
> - All attempts returned < 200 chars → `current_status = 'SCRAPED_STUB'` → Phase 1 skipped; requires manual ingest via extension to enrich
>
> Token cost note: description fetching incurs zero Claude tokens. Phase 1 runs only on `SCRAPED` rows, so daily spend scales with description availability rather than total discovered count.

> **Tier-2 description fetch (`ingest_tier2.js`):** Tier-2 scrapers already have a Puppeteer browser open. After extracting listing metadata (company, role, URL) from each listing card, visit each `job_url` to fetch the full description — reuse the open browser via `browser.newPage()`. Apply the same two-step strategy: plain `fetch` with `humanClientSpoofHeaders` first; Puppeteer fallback if < 200 chars returned. Write result to `role_description`. Set `current_status = 'SCRAPED'` on success; `'SCRAPED_STUB'` if both attempts return < 200 chars. Process job URLs **sequentially** with a 150 ms delay between requests — do not open all pages in parallel.

#### Prompt 1: High-Density Keyword Extraction

| Parameter | Value |
|---|---|
| **Model** | `claude-3-5-sonnet-20241022` |
| **Temperature** | `0.0` |

**Input Payload:**
```
[TARGET JOB DESCRIPTION TEXT]
----------------------------------------------------------------------
{JOB_DESCRIPTION_PAYLOAD}
----------------------------------------------------------------------

[TASK SPECIFICATION]
Isolate and extract all key technical competencies required for this role.

[STRUCTURAL SCHEMATIC]
Return a raw JSON payload matching this exact format:
{
  "tech_stack_required": ["list", "of", "explicit", "frameworks"],
  "experience_constraints": {
    "minimum_months_required": 0,
    "preferred_academic_year": "string_or_any"
  },
  "soft_skill_priorities": ["list", "of", "interpersonal", "focuses"],
  "domain_classification": "SWE" | "AI_ML" | "COMP_BIO" | "HEALTH_TECH"
}

> **Column mapping:** Store the full Prompt 1 JSON object in `extracted_keywords` (JSONB). Parse `domain_classification` separately and write it to `jobs_tracker.track_focus` — values match `track_focus_enum` directly with no transformation.
```

#### Prompt 3: Objective ATS Matching & Validation Roadmap

| Parameter | Value |
|---|---|
| **Model** | `claude-3-5-sonnet-20241022` |
| **Temperature** | `0.0` |

**Input Payload:**
```
[CANDIDATE MASTER RESUME SYSTEM VAULT TEXT]
----------------------------------------------------------------------
{MASTER_RESUME_TEXT}
----------------------------------------------------------------------
[PREVIOUSLY EXTRACTED TARGET KEYWORDS JSON]
----------------------------------------------------------------------
{EXTRACTED_KEYWORDS_JSON}
----------------------------------------------------------------------

[TASK SPECIFICATION]
Compare the candidate's master resume profile text against the target requirements array.
Identify missing skills and compute a strict matching score.

[STRUCTURAL SCHEMATIC]
Return a raw JSON payload matching this exact format:
{
  "ats_alignment_score": 85,
  "missing_keywords_found": ["term1", "term2"],
  "optimization_roadmap": "A clear, concise two-sentence tactical summary detailing which
  alternative projects should be pulled from the master repository to bridge these specific gaps."
}

> **Column mapping:** `ats_alignment_score` → `jobs_tracker.ats_baseline_score` (INT), `missing_keywords_found` → `jobs_tracker.identified_gaps` (TEXT[]), `optimization_roadmap` → `jobs_tracker.optimization_roadmap` (TEXT).
```

---

### 4.3 Phase 2 — On-Demand Dynamic Optimization Prompt Suite

#### `master_resume.md` — Loading and Expected Format

Load once at server startup in `server.js`:

```js
const masterResumeText = fs.readFileSync(
  path.join(__dirname, '../../vault/master_resume.md'), 'utf8'
);
if (!masterResumeText) throw new Error('vault/master_resume.md missing — populate before starting server');
```

The file uses clearly-labeled Markdown headers. Required sections:
- `## Skills` — technical skills grouped by track (SWE, AI_ML, COMP_BIO, HEALTH_TECH)
- `## Experience` — work history with bullet points
- `## Projects` — personal or academic projects with technology stacks

The file also contains embedded AI agent context notes and a brief general experience description. Claude reads the full file as `{MASTER_RESUME_TEXT}` — no section parsing required.

---

#### Prompt 2: Contextual Project Bullet Refinement Engine

| Parameter | Value |
|---|---|
| **Model** | `claude-3-5-sonnet-20241022` |
| **Temperature** | `0.3` |

**Input Payload:**
```
[CANDIDATE MASTER RESUME SYSTEM VAULT TEXT]
----------------------------------------------------------------------
{MASTER_RESUME_TEXT}
----------------------------------------------------------------------
[IDENTIFIED MISSING SYSTEM TERMS ARRAYS]
----------------------------------------------------------------------
{MISSING_KEYWORDS_FOUND}
----------------------------------------------------------------------

[TASK SPECIFICATION]
Rewrite the project bullet points from the relevant domain resume track.
Integrate the identified missing keywords into the candidate's historical narratives.

[STRICT WRITING SAFEGUARDS]
1. Only incorporate a missing tool if the master resume text confirms the candidate has
   experience with a parallel technology.
2. Do not change, inflate, or invent any numeric metrics, percentage increases, or cost
   savings. Retain all existing metrics exactly as written.
3. Format optimization: Ensure the final output matches single-page constraints. If the
   text volume expands significantly, cleanly drop non-essential bullets.

[STRUCTURAL OUTLINE]
Wrap your finalized Markdown response inside matching delimiters:
<tailored_resume_source>
# [Candidate Name]
... Optimized Markdown Content ...
</tailored_resume_source>
```

**Parsing Prompt 2 output — extract resume Markdown before passing to Prompts 4 and 5:**
```js
const match = claudeResponse.content[0].text.match(
  /<tailored_resume_source>([\s\S]*?)<\/tailored_resume_source>/
);
const tailoredMarkdown = match ? match[1].trim() : null;
if (!tailoredMarkdown) throw new Error('Prompt 2 returned no <tailored_resume_source> block');
```

#### Prompt 4: Hiring Manager 10-Second Filter Simulation

| Parameter | Value |
|---|---|
| **Model** | `claude-3-5-sonnet-20241022` |
| **Temperature** | `0.5` |

**Input Payload:**
```
[PROPOSED RESUME MARKDOWN]
----------------------------------------------------------------------
{TAILORED_RESUME_MARKDOWN}
----------------------------------------------------------------------

[TASK SPECIFICATION]
Simulate a cynical engineering manager scanning this resume for exactly 10 seconds.
Focus on checking for deep technical capability and clear project ownership.

[OUTPUT CONFIGURATION]
Provide an unvarnished bulleted breakdown of potential red flags, weak phrasing,
or structural vulnerabilities that could risk a rejection.
```

#### Prompt 5: Recruiter 6-Second Checklist Triage Screen

| Parameter | Value |
|---|---|
| **Model** | `claude-3-5-sonnet-20241022` |
| **Temperature** | `0.2` |

**Input Payload:**
```
[PROPOSED RESUME MARKDOWN]
----------------------------------------------------------------------
{TAILORED_RESUME_MARKDOWN}
----------------------------------------------------------------------

[TASK SPECIFICATION]
Simulate an internal recruiter parsing this profile on a 6-second timeline.
Check for baseline criteria compliance: graduation year alignment, authorization
parameters, and clear keyword matching tags.

[OUTPUT CONFIGURATION]
Return a strict assessment indicating if the application cleanly lands in the
interview pool or risks being filtered out by automated tracking mechanisms.
```

---

#### Prompt 6: Personalized Cold Outreach Generator

| Parameter | Value |
|---|---|
| **Model** | `claude-3-5-sonnet-20241022` |
| **Temperature** | `0.7` |

Triggered via `POST /api/generate-outreach`. Also runnable as a standalone script: `node src/cloud/generate_outreach.js --job-id <uuid> --recipient-name "Name" --connection "Context"`.

**Input Payload:**
```
[CANDIDATE BACKGROUND]
----------------------------------------------------------------------
{MASTER_RESUME_TEXT}
----------------------------------------------------------------------
[TARGET ROLE CONTEXT]
----------------------------------------------------------------------
Company: {COMPANY_NAME}
Role: {ROLE_CLEAN}
Description: {ROLE_DESCRIPTION}
----------------------------------------------------------------------
[RECIPIENT PROFESSIONAL PROFILE]
----------------------------------------------------------------------
Name: {RECIPIENT_NAME}
Title: {RECIPIENT_TITLE}
Profile/Bio: {RECIPIENT_PROFILE_TEXT} (paste LinkedIn About or leave blank)
----------------------------------------------------------------------
[IDENTIFIED CONNECTION CONTEXT]
----------------------------------------------------------------------
{CONNECTION_CONTEXT}
(Examples: "Both attended UIUC", "Recipient previously at Tempus AI — same as candidate's internship",
"Same home city: Chicago", "Shared research area: computational genomics")

[TASK SPECIFICATION]
Write a short, personalizable cold outreach email following this exact structure:

LINE 1 (Credibility hook): One sentence — who you are and why you are credible. Lead with
a quantifiable credential or real experience that earns the right to continue reading.
Reference a real internship, institution, or measurable outcome immediately.

LINE 2 (The mirror): Find one thing about {RECIPIENT_NAME} that almost no one else would
notice from casual profile browsing — a niche project, a brief stint at a lesser-known
company, a specific technical area, a geographic or institutional thread. Connect it directly
to the candidate's experience. Goal: recipient reads this and thinks "this person actually
looked."

LINE 3–4 (Alignment, 1–2 sentences): Explain how the candidate's background applies to
{COMPANY_NAME}'s current focus. Draw from the role description. Be specific — never use
phrases like "passionate about innovation."

LINE 5 (The ask): A small, specific, low-friction ask that would feel strange to decline.
Something like: "Would you have 15 minutes to hear how [specific thing referenced earlier]
worked out?" or "I'd love 15 minutes to learn more about [specific aspect of their work
you mentioned in LINE 2]." Name a time window ("sometime next week"). Never say "at your
convenience."

[OUTPUT FORMAT]
Return a raw JSON object:
{
  "cold_email_subject": "under 60 chars — reference the connection, no clickbait",
  "cold_email_body": "150–200 words max, following the LINE 1–5 structure above",
  "linkedin_note": "under 300 chars — condensed version for LinkedIn connection request",
  "personalization_hooks": ["specific thing noticed about recipient", "connection point used"]
}
```
