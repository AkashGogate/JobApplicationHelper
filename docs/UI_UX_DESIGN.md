# UI/UX Design Brief
## Application Automation Engine (AAE)

---

## 1. Chrome Extension Popup Interface

### 1.1 Layout Blueprint

The extension popup maximizes data density within a compact, non-resizable frame. No heavy framework animations — maintains rapid response times.

```
+─────────────────────────────────────────────────────────+
| [●] TRACKING ENGINE ACTIVE (GREEN)        [✕] CLOSE     |
+─────────────────────────────────────────────────────────+
| ORGANIZATION: Stripe, Inc.                              |
| POSITION    : Software Engineer Intern (Core Payments)  |
+─────────────────────────────────────────────────────────+
| ALIGNMENT METRIC SCORE: [ 89% ]                         |
| ACTIVE WORKSTREAM TRACK: [ SWE ]                        |
+─────────────────────────────────────────────────────────+
|  [ ATS KEYWORDS ]  | [ OUTREACH TEXT ] | [ SYSTEM SET ] |
+─────────────────────────────────────────────────────────+
| MISSING CORE COMPETENCIES:                              |
|  • gRPC Interfaces                                      |
|  • Distributed Redis Clusters                           |
|  • Go Channel Concurrency Routines                      |
|                                                         |
| ACTIONABLE ROADMAP:                                     |
|  Swap out generic Python networking projects for the    |
|  high-throughput Go systems profile from master vault.  |
+─────────────────────────────────────────────────────────+
| [ BUTTON: TRIGGER INTERACTIVE LOCAL COMPILATION RUN ]   |
+─────────────────────────────────────────────────────────+
| PIPELINE STATE:                                         |
| [ ] SCRAPED  [ ] REVIEWING  [✓] COMPILED  [ ] APPLIED   |
+─────────────────────────────────────────────────────────+
| [ LINK: OPEN SYSTEM WORKSPACE PANEL ]                   |
+─────────────────────────────────────────────────────────+
```

### 1.2 UI Component Interaction Rules

**Tab View States**

Tab modifications must handle layout toggles purely using CSS class rules. This prevents UI performance lag from constant DOM rendering cycles.

```css
.tab-content {
  display: none;
}

.tab-content.active {
  display: block;
}
```

**Floating Clipboard Triggers**

All fields containing generated outreach templates must overlay an absolute-positioned copy button. Clicking it:
1. Copies the text string to the system clipboard
2. Flashes the element's border green (`#22c55e`) for exactly **1.2 seconds** to confirm the action

**Status Indicator**

| State | Color |
|---|---|
| Tracking active | `#22c55e` (green) |
| Budget ceiling hit | `#ef4444` (red) |
| Processing | `#f59e0b` (amber) |
| Idle / untracked | `#6b7280` (gray) |

---

### 1.3 Manifest V3 Configuration (`src/extension/manifest.json`)

Full manifest required for the extension to load. Missing entries cause silent failures in MV3.

```json
{
  "manifest_version": 3,
  "name": "AAE Tracking Extension",
  "version": "1.0.0",
  "description": "Application Automation Engine — ATS overlay and job tracker",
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
    "default_popup": "popup.html",
    "default_title": "AAE"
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

---

### 1.4 Popup State: DB-MISS

The wireframe in §1.1 shows the DB-HIT state. When `GET /api/check-job` returns `{ "found": false }`, the popup must render the DB-MISS state instead:

```
+───────────────────────────────────────────────────────+
| [●] TRACKING ENGINE ACTIVE (GREEN)        [×] CLOSE     |
+───────────────────────────────────────────────────────+
| TARGET UNTRACKED                                        |
| This job listing has not been ingested.                 |
+───────────────────────────────────────────────────────+
| [ BUTTON: MANUALLY INGEST THIS LISTING ]                |
+───────────────────────────────────────────────────────+
```

Button behavior: grabs `document.documentElement.innerText` (captures more content than `document.body.innerText` on some ATS platforms), POSTs to `POST /api/ingest-manual`. Shows loading spinner while Phase 1 runs (~30s). On `200`, popup re-renders in full DB-HIT state automatically. On `503` budget ceiling: shows "Ingested as SCRAPED — AI enrichment paused (budget ceiling active)" with ATS score and keywords grayed out.

### 1.5 Popup Loading State

The "TRIGGER INTERACTIVE LOCAL COMPILATION RUN" button triggers a 30–60 second operation (Prompts 2→4→5 + Puppeteer). The popup must show a loading state while this runs:

```
+───────────────────────────────────────────────────────+
| PIPELINE: COMPILING...                                  |
| █████████████████████████████████░░░░░░░░░░░ (pulsing)  |
|                                                         |
| > Executing Prompt 2: Bullet Synthesis...               |
| > Executing Prompt 4: Manager Screen...                 |
| > Generating PDF output...                              |
+───────────────────────────────────────────────────────+
```

Status lines update via SSE stream from `POST /api/compile`. Button disables during run; re-enables on completion or error.

---

### 1.6 Popup Tab: OUTREACH TEXT

**Pre-generation state** (before Prompt 6 has run for this job):

```
+───────────────────────────────────────────────────────+
| GENERATE PERSONALIZED OUTREACH                          |
+───────────────────────────────────────────────────────+
| Recipient Name  [________________________]              |
| Recipient Title [________________________]              |
| Connection      [________________________]              |
|                 e.g. "Both attended UIUC" or           |
|                 "Mutual: Tempus AI internship"          |
| Profile Bio     [paste LinkedIn About...  ]             |
|                 [                          ]            |
|                 (optional but improves specificity)     |
| [ GENERATE — POST /api/generate-outreach ]              |
+───────────────────────────────────────────────────────+
```

Connection types in order of strength: shared university/high school → shared employer or research affiliation → shared home city/region → shared niche interest visible in public profile or papers.

**Post-generation state** (after Prompt 6 returns — saved to DB):

```
+───────────────────────────────────────────────────────+
| SUBJECT                                   [COPY]       |
| UIUC → Stripe: distributed systems thread              |
+───────────────────────────────────────────────────────+
| EMAIL BODY                                [COPY]       |
| Hi Sarah,                                              |
| I'm a junior at UIUC studying CS with a distributed... |
| ...                                                    |
| (scrollable if > 6 lines)                              |
+───────────────────────────────────────────────────────+
| LINKEDIN NOTE (< 300 chars)               [COPY]       |
| Hi Sarah — fellow Illini here, currently at...         |
+───────────────────────────────────────────────────────+
| HOOKS: ["Both attended UIUC", "Tempus AI overlap"]     |
+───────────────────────────────────────────────────────+
| [ REGENERATE ]                                         |
+───────────────────────────────────────────────────────+
```

Saves `cold_email_subject`, `cold_email_draft`, `linkedin_note_draft` to the job row on generation.

---

### 1.7 Popup Tab: SYSTEM SET

Read-only metadata panel. Renders directly from the DB HIT response object — no additional API call.

```
+───────────────────────────────────────────────────────+
| SYSTEM METADATA                                         |
+───────────────────────────────────────────────────────+
| STATUS         [ REVIEWING ]                            |
| DISCOVERED     Jun 12, 2026 at 9:14 AM CDT             |
| POSTED         Jun 11, 2026  (— if null)               |
| SOURCE         SimplifyJobs/Summer2027-Internships      |
+───────────────────────────────────────────────────────+
| ROLE DESCRIPTION                                        |
+───────────────────────────────────────────────────────+
| "We're looking for a software engineer intern to       |
|  work on our distributed payment infrastructure..."    |
| (scrollable — max-height: 180px; overflow-y: auto)     |
| Shows "No description available." if role_description  |
| is null.                                               |
+───────────────────────────────────────────────────────+
| PERSONAL NOTES                          [SAVE]          |
| [editable textarea ─────────────────────────────────]  |
| [writes to jobs_tracker.customized_markdown via        |
|  PATCH /api/jobs/:id { "customized_markdown": "..." }] |
+───────────────────────────────────────────────────────+
```

Date rendering: `new Date(date_discovered).toLocaleString('en-US', { timeZone: 'America/Chicago' })`.
`posted_date` shows `—` if `null`.

---

## 2. Localhost Workspace Interface

### 2.1 Layout Blueprint

The configuration workspace serves as the analytics panel and compilation debugger. Built as a **single-page layout** using a strict CSS Grid canvas — top data console and bottom split-pane interactive drawer.

```
+───────────────────────────────────────────────────────────────────────────────────+
| APPLICATION CORE MANAGEMENT DASHBOARD              [24HR BALANCE: $0.34]          |
+───────────────────────────────────────────────────────────────────────────────────+
| Query... [Stripe        ]  Track: [SWE   ]  Status Filter: [Reviewing    ]        |
+───────────────────────────────────────────────────────────────────────────────────+
| COMPANY       | ROLE                        | TRACK  | ATS  | SOURCE    | STATUS  |
+───────────────────────────────────────────────────────────────────────────────────+
| Stripe        | SWE Intern (Core Payments)  | SWE    | 89%  | Simplify  | REVIEWING |
| Databricks    | AI Infrastructure Assoc.    | AI_ML  | 64%  | YC Careers| SCRAPED   |
| Vertex Pharma | Computational Geneticist    | CompBio| 92%  | BioTech   | COMPILED  |
+───────────────────────────────────────────────────────────────────────────────────+
| INSPECTION & COMPILATION PANE  (Active: Stripe)                                   |
|                                                                                   |
| [ INGESTED CONTEXT PANEL ]           | [ LIVE AI TERMINAL MONITOR ]              |
| "Candidate must demonstrate          | > Initializing pipeline engine...         |
|  knowledge of high-throughput,       | > Executing Prompt 2: Synthesis Core...   |
|  fault-tolerant network topologies,  | > Injecting: gRPC, Redis, Go Concurrency  |
|  distributed cache infrastructure,   | > Document fits safety bounds. ✓          |
|  and real-time data pipelines."      +-------------------------------------------+
|                                      | [ RUN HEADLESS PUPPETEER COMPILE ]        |
+───────────────────────────────────────────────────────────────────────────────────+
```

### 2.2 CSS Grid Layout Specification

```css
.workspace-layout {
  display: grid;
  grid-template-rows: auto auto 1fr auto;
  grid-template-areas:
    "header"
    "filters"
    "table"
    "drawer";
  height: 100vh;
}

.drawer-pane {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px;
}
```

### 2.2b Font Loading Strategy

`JetBrains Mono` and `Inter` are not system fonts and cannot be loaded from Google Fonts CDN inside a Chrome extension — Manifest V3's default Content Security Policy blocks external font URLs. Both fonts must be **bundled locally** inside the extension package.

1. Download WOFF2 files:
   - **JetBrains Mono** (Regular 400, Bold 700): `https://github.com/JetBrains/JetBrainsMono/releases` — download the release zip, extract `fonts/webfonts/JetBrainsMono-Regular.woff2` and `JetBrainsMono-Bold.woff2`
   - **Inter** (Regular 400, Medium 500, SemiBold 600): `https://github.com/rsms/inter/releases` — download the release zip, extract the `.woff2` files from `docs/font-files/Inter/` or `web/`
   - Alternatively: Google Fonts download button at `fonts.google.com/specimen/JetBrains+Mono` and `fonts.google.com/specimen/Inter` → "Download family" (delivers `.ttf`; convert with `npx ttf2woff2` or use Fonttools)
2. Place them at `src/extension/fonts/`. Required filenames (must match `@font-face` src declarations exactly):
   ```
   src/extension/fonts/
   ├── JetBrainsMono-Regular.woff2
   ├── JetBrainsMono-Bold.woff2
   ├── Inter-Regular.woff2
   ├── Inter-Medium.woff2
   └── Inter-SemiBold.woff2
   ```
3. Declare them in `popup.css` using `@font-face` with relative paths:

```css
@font-face {
  font-family: 'JetBrains Mono';
  src: url('./fonts/JetBrainsMono-Regular.woff2') format('woff2');
  font-weight: 400;
}
@font-face {
  font-family: 'Inter';
  src: url('./fonts/Inter-Regular.woff2') format('woff2');
  font-weight: 400;
}
```

---

### 2.3 Typography & Color System

| Token | Value | Usage |
|---|---|---|
| `--color-bg` | `#0f172a` | Base background |
| `--color-surface` | `#1e293b` | Card / panel surface |
| `--color-border` | `#334155` | Table borders, dividers |
| `--color-text-primary` | `#f1f5f9` | Primary labels |
| `--color-text-muted` | `#94a3b8` | Secondary metadata |
| `--color-accent-green` | `#22c55e` | Success, compiled state |
| `--color-accent-amber` | `#f59e0b` | Warning, reviewing state |
| `--color-accent-red` | `#ef4444` | Error, budget ceiling |
| `--color-accent-blue` | `#3b82f6` | Interactive elements |
| `--font-mono` | `'JetBrains Mono', monospace` | Terminal output, hashes |
| `--font-sans` | `'Inter', system-ui` | UI labels, body |

### 2.4 Responsive Behavior

The workspace is designed for a **single-user desktop context** (macOS, minimum 1440×900). No mobile breakpoints required. The extension popup is fixed at **380px wide × 580px tall** — non-resizable.
