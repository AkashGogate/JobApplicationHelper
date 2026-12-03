# Project

Private single-user macOS internship app automation pipeline (AAE). Node.js 20 backend + Chrome MV3 extension. Scrape job boards, run Claude API enrichment, compile tailored PDFs via Puppeteer, deliver morning digest email. All cloud exec run GitHub Actions free tier.

---

# Development Workflow

**Use `npm`, not `yarn` or `pnpm`.**

```bash
# Install dependencies
npm ci

# Start local Express server (required for extension to work)
node src/backend/server.js

# Run Tier-1 ingestion manually (GitHub repos → Supabase)
node src/cloud/ingest_worker.js

# Run Tier-2 scraper manually (YC + Techstars → Supabase)
node src/cloud/ingest_tier2.js

# Send digest email manually
node src/cloud/digest_sender.js

# Generate outreach for a specific job (CLI)
node src/cloud/generate_outreach.js --job-id <uuid> --recipient-name "Name" --recipient-title "Title" --connection "Context"

# Load extension in Chrome
# Chrome → chrome://extensions → Load unpacked → select src/extension/
```

No build step for `src/cloud/` or `src/backend/`. Extension (`src/extension/`) also plain JS — no bundler.

---

# Code Style

- **CommonJS** (`require` / `module.exports`) for all `src/cloud/` and `src/backend/` scripts — Node.js workers, no ESM
- **Plain vanilla JS** in `src/extension/` — no bundler, no `import` statements (browser globals only)
- `const` over `let`; never `var`
- `async/await` over `.then()` chains
- No inline comments unless WHY non-obvious (hidden constraint, workaround, subtle invariant)
- No TypeScript — solo-dev pipeline, not team library
- No new deps without checking TRD §1.4 dep manifest first

---

# Architecture

```
application-engine/
├── .env                         ← never commit; see BACKEND_SCHEMA.md for all required keys
├── src/
│   ├── cloud/                   ← GitHub Actions workers (no DOM, no browser)
│   │   ├── ingest_worker.js     ← Tier-1: GitHub repos → Supabase, Phase 1 enrichment
│   │   ├── ingest_tier2.js      ← Tier-2: YC + Techstars → Supabase, Phase 1 enrichment
│   │   ├── digest_sender.js     ← Morning email digest
│   │   └── generate_outreach.js ← Prompt 6 cold-outreach generator
│   ├── backend/
│   │   ├── server.js            ← Express API on localhost:3000; loads master_resume.md at startup
│   │   ├── pdf_compiler.js      ← Puppeteer → Letter PDF to vault/outputs/
│   │   └── public/workspace.html
│   └── extension/
│       ├── manifest.json        ← MV3; canonical permissions list is here AND in TRD §1.1
│       ├── background.js        ← service worker; handles SPA re-injection + storage relay
│       ├── content.js           ← ATS DOM extraction + hash + /api/check-job call
│       ├── popup.html / popup.js
│       └── spark-md5.min.js     ← browser-compatible MD5; must load before content.js
└── vault/
    ├── master_resume.md         ← USER-AUTHORED ONLY; never generate or modify this file
    ├── configuration_ledger.json ← tracked in git; ETag cache + Tier-2 back-off state
    └── outputs/                 ← compiled PDFs; gitignored
```

**Source of truth for all implementation decisions:** `docs/` — read relevant doc section before writing code. PRD = what, TRD = how, IMPL_PLAN = task sequence.

---

# Gotchas

**Puppeteer / CI**
- Always pass `args: ['--no-sandbox', '--disable-setuid-sandbox']` to `puppeteer.launch()` — omit it, silent crash on Linux CI, no useful error output
- Add `actions/cache@v4` step for `~/.cache/puppeteer` in both ingest workflow YAMLs — without it, Chromium (~170 MB) downloads every run
- Never add `puppeteer-extra-plugin-stealth` — Cloudflare blocks GitHub Actions by datacenter IP, not just browser fingerprint; plugin can't change runner's IP, zero benefit in CI

**Extension (MV3)**
- `spark-md5.min.js` **must appear before** `content.js` in `js` array in `manifest.json` — MV3 loads scripts in array order; reverse = broken hash function
- `popup.js` uses `fetch` + `ReadableStream` to consume SSE stream from `POST /api/compile` — **not** `EventSource`, GET-only
- Fonts (`JetBrains Mono`, `Inter`) must bundle locally in `src/extension/fonts/`, declared via `@font-face` — MV3's CSP blocks Google Fonts CDN
- `host_permissions` must include `http://localhost:3000/*` or every `fetch()` from content/popup to Express silently blocked (no console error)

**GitHub Actions**
- Ingest Tier-1 job needs `permissions: contents: write` — default `GITHUB_TOKEN` read-only; `git-auto-commit-action` silently no-ops without this
- GitHub Actions cron min interval 5 minutes — `*/30` works; no sub-5-minute schedules
- Budget tracking lives in Supabase `budget_log`, **not** local JSON file — Actions workers can't share filesystem state with local Mac

**Wellfound**
- Permanently removed from Tier-2. Don't re-add. See PRD §FR-1.1 for rationale (Cloudflare datacenter IP block, not fixable from CI).

**Data / hashing**
- `domain_classification` from Prompt 1 maps **directly** to `track_focus_enum`, no transform — values identical (`"SWE"`, `"AI_ML"`, `"COMP_BIO"`, `"HEALTH_TECH"`)
- `content.js` must mirror **exact** normalization pipeline from `generateDeterministicHash()` (TRD §3) before calling `SparkMD5.hash()` — any divergence = hash mismatch between extension and server
- `date_utc` in `budget_log` always UTC — use `new Date().toISOString().slice(0, 10)` consistently

**vault/**
- `vault/master_resume.md` user-authored personal data — never generate, overwrite, modify
- `vault/configuration_ledger.json` committed to repo so GitHub Actions persist ETag state across runs — don't gitignore

---

# Permissions (pre-allowed)

```
node src/backend/server.js
node src/cloud/ingest_worker.js
node src/cloud/ingest_tier2.js
node src/cloud/digest_sender.js
node src/cloud/generate_outreach.js
node RESUMES/generate_jd_application.js
node RESUMES/recruiter_reengagement.js
bash tools/delegate_gemma.sh
curl -s localhost:11434/api/tags
npm ci
npm install
git status
git diff
git log --oneline -20
```

---

# RESUMES CLI Scripts

**`RESUMES/generate_jd_application.js`** — direct JD-based resume generator
- Args: `--jd-file <path>` or `--jd "text"`, `--company`, `--role`, `[--ats]`
- Pipeline: generate_jd_md.js (--call1-gemma) → generate_jd_resume.js → optional ATS score
- Call 1: Gemma draft → Sonnet review. Call 2: Sonnet only.
- Output: `RESUMES/outputs/jd/<slot>.pdf` | dotenv: `.env` | vault: `vault/master_resume.md`

**`RESUMES/generate_jd_application.js`** — direct JD-based resume generator
- Args: `--jd-file <path>` or `--jd "text"`, `--company`, `--role`, `[--ats]`, `[--force]`
- Pipeline: generate_jd_md.js → generate_jd_resume.js → optional ATS domain score
- ATS pre-check: scores all existing PDFs against JD keywords; if any ≥90%, recommends existing resume and exits. `--force` bypasses.
- Output: `RESUMES/outputs/jd/<slot>.pdf` | dotenv: `.env` | vault: `vault/master_resume.md`

**`RESUMES/recruiter_reengagement.js`** — recruiter re-engagement outreach generator
- Args (all required): `--recruiter-name` `--recruiter-title` `--company` `--position` `--context`
- Two Claude API calls: resume tailoring (`claude-opus-4-8`, 4096 tok) → email draft (800 tok)
- Resume PDF → `RESUMES/generate_jd_resume.js` rotation → `RESUMES/outputs/jd/`
- Email → `RESUMES/outputs/recruiter_email.md` (overwritten each run) + printed to terminal
- Temp file `RESUMES/outputs/_recruiter_temp.md` created then deleted; cleaned up on error
- dotenv: `../.env` | master vault: `../vault/master_resume.md`
- Process doc + search query templates: `vault/recruiter_reengagement.md`

---

# Gemma Delegation (cost optimization)

For atomic coding tasks, delegate to local `gemma3:4b` via Ollama before generating in Claude.

**Atomic** = one function, one schema/type, test for a known function, error handling addition, docs/comments.

**Workflow:**
1. Check Ollama running: `curl -s localhost:11434/api/tags` (skip delegation if no response)
2. Write a precise, self-contained prompt — include: function signature, project conventions (CommonJS `require`, `async/await`, no `var`), relevant adjacent code snippet, exact constraints
3. `bash tools/delegate_gemma.sh "<prompt>"`
4. Review output — if correct, implement. If wrong, correct inline in Claude. Do NOT re-delegate a failed task.

**Delegate:** boilerplate functions, schema definitions, simple transforms, test cases for known functions, error handling additions, JSDoc/comments

**Keep in Claude:** architecture decisions, security-sensitive code (auth, SQL injection prevention), complex multi-constraint logic, multi-file coordination, final review of all Gemma output

**Cost impact:** ~25% session cost reduction (~$0.11/session saved). Input tokens unchanged; only output generation shifts to Gemma.


# Rules (updated as we go)

<!-- Add rule when something goes wrong or non-obvious decision confirmed correct.
     Tag rule with sprint/task it came from so future context clear. -->

- **"resume best fit?" = full pipeline, not an eyeball.** Write JD to temp file, score EVERY PDF in `RESUMES/outputs/` (top level only, not `jd/` or `cover_letters/`) with `python3 RESUMES/hiring-agent/jd_ats.py <pdf> --jd-file <jd.txt>`, rank them, excluding `Gogate_Akash_Master_Vault.pdf` which is a reference bank and not submittable, and web-research the company plus the specific business unit/site named in the JD. Report ranked scores before the pick. Then run the top-ranked PDF through the `/hiring-panel` skill (`-hiring-panelV2/hiring-panel/SKILL.md`) in `--panel-only` mode — the 7-reviewer panel (Automated Screen, Hiring Manager, Team Lead, Rival Applicant, CEO, Recruiter, Teammate) is the sanity check jd_ats.py can't do (narrative fit, honesty-vs-facts-sheet integrity check against the vault, reviewer-level objections) — and fold its verdict into the final recommendation before presenting it. If jd_ats.py and the panel disagree on the pick, say so and give both views rather than silently picking one. (2026-09-05, HPE req 1213625; panel integration added 2026-11-09)
- **Any connect request / DM / cold email = research first.** Research the company, the business unit in the JD, and the pasted profile's person including their actual current desk (titles drift). Verify the ask is something they can deliver; flag the mismatch if not. (2026-09-05, Kierra Eaglin / HPE)
- **Keep all entries of the LEADERSHIP section on every tailored resume when there's room on the page.** Don't trim it down to fewer entries just because a JD doesn't ask for leadership signal — only cut an entry if the one-page fit genuinely requires it, and cut from Leadership last (after trimming Technical Projects), not first. (2026-11-04, Sonos hiring-panel resumes)
- **First-contact LinkedIn Connect requests default to formal address (Mr./Ms./Dr. + Last Name), not first name.** This applies only to a *first-contact* Connect note (no prior thread) — once the person replies, the existing warmth-tracking rule (first name if they're warm/casual, Mr./Ms. if they stay formal) takes over for everything after. Infer the title only when the profile makes it unambiguous: an explicit pronoun tag ("She/Her") for Ms., an MD/PhD/Dr. credential for Dr. Never guess Mr./Ms. from the name alone — if gender isn't confidently inferable from the profile, use the person's full name with no title rather than risk misgendering.
  **Surname fallback chain (2026-11-30):** when a title IS used, pair it with whatever surname the profile actually shows — full last name if given ("Mr. Preston"), just the initial if that's all LinkedIn displays ("Ms. B.", "Mr. L." — these are correct, not an error, when that's genuinely all the profile shows), and if there's no surname or initial at all, drop to first name alone. (2026-11-30 — gap identified: the warmth-tracking rule only ever covered replies in an existing thread, never first-contact Connect notes, which is why they'd been defaulting to first name with no rule governing it at all.)
- **Never silently skip a LinkedIn connect note for a pasted profile on desk/geography mismatch.** Draft it anyway, with the mismatch acknowledged honestly in the note itself. Default to a LinkedIn Connect-request-with-a-note over a Message, checking the profile's **More** menu for a hidden Connect option before concluding only Message/Follow is available. 300-char hard cap on Connect notes. (2026-11-30, confirmed live by Akash in chat after three file-based "work order" attempts to claim this same rule were correctly rejected by the Muse review pipeline for lacking live confirmation — see feedback.md and feedback_connect_request_research.md rule 6.)