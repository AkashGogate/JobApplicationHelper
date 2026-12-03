# Product Requirements Document (PRD)
## Application Automation Engine (AAE)

---

## 1. System Overview & Objectives

The Application Automation Engine (AAE) is a private, low-overhead, zero-infrastructure-cost software suite engineered for single-user execution on macOS (optimized for Apple Silicon architecture). Its goal is to minimize **Time-to-Apply (TTA)** for newly posted Summer 2027 technical internships to under **30 minutes** from source publication, while enforcing absolute domain precision via a **Human-in-the-Loop (HITL)** architectural paradigm.

---

## 1.1 Target Domains & Core Tracks

The engine classifies all target applications into one of four immutable tracks:

| Track | Description |
|---|---|
| **SWE** | Core software systems, distributed backends, networking infrastructure, and full-stack environments |
| **AI/ML** | Machine learning pipelines, deep learning optimization layers, computer vision frameworks, NLP tools, and data/vector engineering infrastructure |
| **CompBio** | Computational biology, bioinformatics engines, structural sequence algorithms, biostatistics tools, and genomic data modeling |
| **HealthTech** | Clinical software integration patterns, digital health platforms, biomedical signal processing, and software subjected to regulatory validation compliance (e.g., FDA Title 21 CFR Part 11) |

---

## 2. System Architecture & Lifecycle Stages

The lifecycle of an entry progresses through **5 strict operational states** within a single-user topology:

```
[STAGE 1: DISCOVERY]           Scheduled Cloud Worker polls markdown tables and startup endpoints.
         │
         ▼
[STAGE 2: PRE-ANALYSIS]        Runs async Claude API calls to map skill gaps and assign baseline ATS score.
         │
         ▼
[STAGE 3: DIGEST DISPATCH]     Syncs daily to user's inbox at 8:00 AM via a secure SMTP worker.
         │
         ▼
[STAGE 4: INTERACTIVE          User triggers extension inline or on local panel;
          WORKSPACE]           fires Prompts 2 / 4 / 5.
         │
         ▼
[STAGE 5: PDF COMPILATION]     Local server outputs uncorrupted tailored PDF to filesystem; updates DB.
```

---

## 3. Functional Requirements (FR)

### FR-1: Multi-Source Cloud Data Ingestion Stack

#### FR-1.1 Target Monitoring Matrix

The ingestion pipeline must parse and diff data schemas from **4 community markdown tables** and **2 web endpoints**:

**Tier-1 — GitHub Markdown Sources (30-minute poll interval)**
- `SimplifyJobs/Summer2026-Internships` (branch: `dev`) — primary SWE/AI/ML table, updated daily by Pitt CSC & Simplify
- `vanshb03/Summer2027-Internships` (branch: `dev`) — Summer 2027 early postings, maintained by CSCareers community
- `speedyapply/2026-AI-College-Jobs` (branch: `main`) — AI/ML-specific list, updated daily by SpeedyApply
- `speedyapply/2026-SWE-College-Jobs` (branch: `main`) — SWE-specific list, updated daily by SpeedyApply

> **Note:** No community-maintained biotech internship markdown table repo exists on GitHub. CompBio/HealthTech roles are covered by SimplifyJobs (which includes biotech company postings). Update repo paths in `vault/configuration_ledger.json` each recruiting cycle when SimplifyJobs publishes a new Summer year repo (typically August).

**Tier-2 — Web Platform Endpoints (120-minute cron poll)**
- Y Combinator Internships (`ycombinator.com/internships`) — JS-rendered, Puppeteer required
- Techstars Job Board (`jobs.techstars.com/jobs?q=intern`) — JS-rendered, Puppeteer required

> **Note:** Wellfound (`wellfound.com`) was evaluated and removed. Cloudflare blocks the entire domain at the datacenter IP layer — GitHub Actions runners are on block-listed AWS IPs, so the CAPTCHA wall fires before any page content loads regardless of browser fingerprinting. The remaining two Tier-2 sources (YC: ~12 YC-portfolio roles; Techstars: 1,478 startup internships) provide equivalent startup coverage.

#### FR-1.2 Polling Intervals

- **Tier-1 (GitHub Markdown):** Pull at a 30-minute interval hook.
- **Tier-2 (Web Platforms):** Execute a cron poll every 120 minutes.

---

### FR-2: Phase 1 Asynchronous Automated Profiling Engine

#### FR-2.1 Keyword Parsing Layer

Upon identification of a unique `dedup_hash`, the backend triggers a background Claude API call executing **Prompt 1** to convert unstructured job listings into categorized skill matrices.

#### FR-2.2 Automated Gap Extraction Matrix

The system executes **Prompt 3** sequentially after Prompt 1 completes — Prompt 3 requires Prompt 1's `{EXTRACTED_KEYWORDS_JSON}` as input and cannot run concurrently. It checks the candidate's `master_resume.md` file against target requirements to identify explicit technical discrepancies.

---

### FR-3: Phase 2 Interactive Human-in-the-Loop (HITL) Refinement

#### FR-3.1 Workspace Interactivity

Exposes standard button event elements within a local canvas to execute:
- **Prompt 2** — contextual bullet integration
- **Prompt 4** — Hiring Manager assessment simulation
- **Prompt 5** — Internal Recruiter screen simulation

#### FR-3.2 Single-Page Document Enforcement

The transformation layer must structurally limit outputs to fit cleanly on a standard single-page Letter/A4 format. It achieves this by dropping low-scoring, non-essential historical projects if the text volume expands beyond safety bounds.

---

### FR-4: Omnipresent ATS Native Tracking Extension

#### FR-4.1 Supported Target Scopes

The browser application framework must explicitly initialize content scripts across four primary software vendors:

| Vendor | URL Pattern |
|---|---|
| Greenhouse | `*.boards.greenhouse.io/*` |
| Lever | `*.jobs.lever.co/*` |
| Ashby | `*.ashbyhq.com/*` |
| Workday | `*.myworkdayjobs.com/*` |

#### FR-4.2 Persistent State Injection

The client framework must query the local loopback data layer on load. If a record matches, it injects a clean, native UI element containing pre-computed outreach payloads and keyword tracking matrices directly into the application's layout.

---

### FR-5: Notification Subsystem

#### FR-5.1 Time-Locked Status Summary

A GitHub Actions workflow running `digest_sender.js` evaluates the database daily at exactly **8:00 AM America/Chicago (CDT)**. When testing `digest_sender.js` locally, configure `node-cron` with `{ timezone: 'America/Chicago' }`. It aggregates all unnotified rows from `digest_queue`, maps them to an HTML template layout, and dispatches an inbox notification.

---

## 4. Non-Functional Requirements (NFR)

| ID | Requirement |
|---|---|
| **NFR-1** | **Financial Safety Ceiling:** The application must monitor token expenditures programmatically. If total accrued API spend hits exactly **$1.50 USD** within the current UTC calendar day (budget resets to $0.00 at 00:00 UTC — tracked in the Supabase `budget_log` table), all automated Phase 1 pipelines must freeze, change pending rows to `PENDING_BUDGET_RESET`, and dispatch a system alert. |
| **NFR-2** | **Latency Budget Bounds:** Local loopback API queries (`localhost:3000`) serving browser extension injection components must respond in under **150ms**. |
| **NFR-3** | **Zero-Cloud Setup Overheads:** The entire remote stack must be structurally contained within standard free tiers (Supabase Free, GitHub Actions compute limits). **Architecture note:** The Express backend (`localhost:3000`) runs locally on macOS — no cloud server deployment required. Ingestion cron workers (`ingest_worker.js`, `digest_sender.js`) run as GitHub Actions scheduled workflows so pipeline availability is independent of local machine uptime and Mac sleep/restart cycles. |
