# Backend Database Schema
## Application Automation Engine (AAE) — Supabase PostgreSQL

---

## Production Migration DDL

```sql
-- Enable standard cryptographic extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ─────────────────────────────────────────────────────────────────
-- 1. Enumerated Type Systems
-- ─────────────────────────────────────────────────────────────────

CREATE TYPE track_focus_enum AS ENUM (
  'SWE',
  'AI_ML',
  'COMP_BIO',
  'HEALTH_TECH'
);

CREATE TYPE application_status_enum AS ENUM (
  'SCRAPED',
  'SCRAPED_STUB',
  'REVIEWING',
  'COMPILED',
  'APPLIED',
  'ARCHIVED',
  'PENDING_BUDGET_RESET'
);

-- ─────────────────────────────────────────────────────────────────
-- 2. Drop Dependent Structural Entities Safely
-- ─────────────────────────────────────────────────────────────────
-- ⚠  RUN ONCE ON INITIAL SETUP ONLY.
-- Re-running on a populated database permanently destroys all data.
-- For schema changes after initial deployment, write incremental
-- ALTER TABLE migrations instead of re-running this script.

DROP TABLE IF EXISTS digest_queue CASCADE;
DROP TABLE IF EXISTS jobs_tracker CASCADE;
DROP TABLE IF EXISTS budget_log CASCADE;

-- ─────────────────────────────────────────────────────────────────
-- 3. Core Operational Tracking Table
-- ─────────────────────────────────────────────────────────────────

CREATE TABLE jobs_tracker (
    id                   UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    dedup_hash           VARCHAR(32) UNIQUE NOT NULL,       -- Core MD5 deduplication key

    -- Normalized Text Fields
    company_raw          VARCHAR(255) NOT NULL,
    company_clean        VARCHAR(255) NOT NULL,
    role_raw             VARCHAR(255) NOT NULL,
    role_clean           VARCHAR(255) NOT NULL,
    posted_date          TIMESTAMPTZ DEFAULT NULL,             -- Listing publication date when parseable from source
    role_description     TEXT DEFAULT NULL,                    -- Raw job description text (used as {JOB_DESCRIPTION_PAYLOAD} in prompts)
    job_url              TEXT NOT NULL,
    source_origin        VARCHAR(100) NOT NULL,
    -- Prompt 1 "domain_classification" maps here directly (values match enum 1:1)
    -- NULL until Prompt 1 runs; initial SCRAPED/SCRAPED_STUB rows are written before classification
    track_focus          track_focus_enum DEFAULT NULL,
    current_status       application_status_enum DEFAULT 'SCRAPED' NOT NULL,

    -- AI-Extracted Context
    ats_baseline_score   INT CHECK (ats_baseline_score >= 0 AND ats_baseline_score <= 100)
                         DEFAULT 0 NOT NULL,
    extracted_keywords   JSONB NOT NULL DEFAULT '{}'::jsonb,
    identified_gaps      TEXT[] NOT NULL DEFAULT '{}'::text[],
    optimization_roadmap TEXT DEFAULT NULL,

    -- Generated Payload Fields (Prompt 6)
    cold_email_subject   VARCHAR(100) DEFAULT NULL,            -- Prompt 6 subject line
    cold_email_draft     TEXT DEFAULT NULL,                    -- Prompt 6 email body
    linkedin_note_draft  TEXT DEFAULT NULL,                    -- Prompt 6 LinkedIn connection note

    -- User Notes
    customized_markdown  TEXT DEFAULT NULL,                    -- Free-text personal tracking notes (user-edited, not AI-generated)

    -- Pipeline Time Matrices
    date_discovered      TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
    date_applied         TIMESTAMP WITH TIME ZONE DEFAULT NULL,
    last_modified        TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL
);

-- ─────────────────────────────────────────────────────────────────
-- 4. Notification Digest Queue Table
-- ─────────────────────────────────────────────────────────────────

CREATE TABLE digest_queue (
    id               BIGSERIAL PRIMARY KEY,
    job_id           UUID REFERENCES jobs_tracker(id) ON DELETE CASCADE UNIQUE NOT NULL,
    notified_status  BOOLEAN DEFAULT FALSE NOT NULL,
    date_queued      TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL
);

-- ─────────────────────────────────────────────────────────────────
-- 5. API Budget Tracking Table
-- ─────────────────────────────────────────────────────────────────

CREATE TABLE budget_log (
    id              BIGSERIAL PRIMARY KEY,
    date_utc        DATE NOT NULL DEFAULT CURRENT_DATE,
    prompt_id       SMALLINT NOT NULL,
    input_tokens    INT NOT NULL DEFAULT 0,
    output_tokens   INT NOT NULL DEFAULT 0,
    cost_usd        DECIMAL(8,6) NOT NULL DEFAULT 0.000000,
    logged_at       TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_budget_log_date ON budget_log(date_utc);

-- ─────────────────────────────────────────────────────────────────
-- 6. Performance Index Definitions
-- ─────────────────────────────────────────────────────────────────

CREATE UNIQUE INDEX idx_jobs_tracker_dedup_hash
  ON jobs_tracker(dedup_hash);

CREATE INDEX idx_jobs_tracker_fuzzy_match
  ON jobs_tracker(company_clean, role_clean);

CREATE INDEX idx_jobs_tracker_status_filter
  ON jobs_tracker(current_status);

CREATE INDEX idx_digest_queue_pending
  ON digest_queue(notified_status)
  WHERE notified_status = FALSE;

-- ─────────────────────────────────────────────────────────────────
-- 7. Auto-Update Trigger for last_modified
-- ─────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION set_last_modified_column()
RETURNS TRIGGER AS $$
BEGIN
   NEW.last_modified = CURRENT_TIMESTAMP;
   RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_jobs_tracker_timestamp_update
BEFORE UPDATE ON jobs_tracker
FOR EACH ROW
EXECUTE FUNCTION set_last_modified_column();
```

---

## Table Reference

### `jobs_tracker`

| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | `UUID` | PK, default generated | Unique row identifier |
| `dedup_hash` | `VARCHAR(32)` | UNIQUE, NOT NULL | MD5 fingerprint for deduplication |
| `company_raw` | `VARCHAR(255)` | NOT NULL | Original company string from source |
| `company_clean` | `VARCHAR(255)` | NOT NULL | Normalized company string |
| `role_raw` | `VARCHAR(255)` | NOT NULL | Original role title from source |
| `role_clean` | `VARCHAR(255)` | NOT NULL | Normalized role string |
| `posted_date` | `TIMESTAMPTZ` | NULLABLE | Listing publication date when parseable from source |
| `role_description` | `TEXT` | NULLABLE | Raw job description text (passed as `{JOB_DESCRIPTION_PAYLOAD}` to Prompts 1 & 3) |
| `job_url` | `TEXT` | NOT NULL | Direct application URL |
| `source_origin` | `VARCHAR(100)` | NOT NULL | Source name (e.g. `SimplifyJobs`) |
| `track_focus` | `track_focus_enum` | NULLABLE, DEFAULT NULL | Domain track — NULL until Prompt 1 runs and sets `domain_classification` |
| `current_status` | `application_status_enum` | DEFAULT `SCRAPED` | Pipeline state (`SCRAPED_STUB` = URL fetch returned no usable description; skips Phase 1 until manual ingest; `PENDING_BUDGET_RESET` = budget ceiling hit mid-run, auto-requeued to `SCRAPED` at next cron startup) |
| `ats_baseline_score` | `INT` | 0–100, DEFAULT 0 | Claude-computed ATS score |
| `extracted_keywords` | `JSONB` | DEFAULT `{}` | Prompt 1 output payload |
| `identified_gaps` | `TEXT[]` | DEFAULT `{}` | Missing keyword terms |
| `optimization_roadmap` | `TEXT` | NULLABLE | Prompt 3 two-sentence tactical summary |
| `cold_email_subject` | `VARCHAR(100)` | NULLABLE | Prompt 6 subject line |
| `cold_email_draft` | `TEXT` | NULLABLE | Prompt 6 email body |
| `linkedin_note_draft` | `TEXT` | NULLABLE | Prompt 6 LinkedIn connection note |
| `customized_markdown` | `TEXT` | NULLABLE | Free-text personal tracking notes (user-edited) |
| `date_discovered` | `TIMESTAMPTZ` | DEFAULT NOW | Ingestion timestamp |
| `date_applied` | `TIMESTAMPTZ` | NULLABLE | Submission timestamp |
| `last_modified` | `TIMESTAMPTZ` | AUTO via trigger | Last row update timestamp |

### `digest_queue`

| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | `BIGSERIAL` | PK | Auto-incrementing queue ID |
| `job_id` | `UUID` | FK → `jobs_tracker.id` ON DELETE CASCADE, UNIQUE | Linked job row (one queue entry per job) |
| `notified_status` | `BOOLEAN` | DEFAULT `FALSE` | Whether morning digest has sent this row |
| `date_queued` | `TIMESTAMPTZ` | DEFAULT NOW | When the row was queued for digest |

### `budget_log`

| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | `BIGSERIAL` | PK | Auto-incrementing log entry ID |
| `date_utc` | `DATE` | DEFAULT CURRENT_DATE | UTC calendar date (used for daily aggregation) |
| `prompt_id` | `SMALLINT` | NOT NULL | Prompt that incurred the cost (1–6) |
| `input_tokens` | `INT` | DEFAULT 0 | Input tokens consumed |
| `output_tokens` | `INT` | DEFAULT 0 | Output tokens generated |
| `cost_usd` | `DECIMAL(8,6)` | DEFAULT 0 | Dollar cost for this call |
| `logged_at` | `TIMESTAMPTZ` | DEFAULT NOW | Exact call timestamp |

**Daily spend query:**
```js
const { data } = await supabase
  .from('budget_log')
  .select('cost_usd')
  .eq('date_utc', new Date().toISOString().slice(0, 10));
const dailySpend = data.reduce((sum, r) => sum + parseFloat(r.cost_usd), 0);
```

---

## Environment Variable Reference

```ini
PORT=3000
LOCAL_HOST_ADAPTER=127.0.0.1
SUPABASE_URL=https://your-project-id.supabase.co
SUPABASE_SERVICE_ROLE_KEY=ey...your-high-privilege-key
ANTHROPIC_API_KEY=sk-ant-api03...your-key
GMAIL_SMTP_AUTHENTICATION_USER=your-account@gmail.com
GMAIL_SMTP_AUTHENTICATION_PASS=your-app-specific-password
GITHUB_PERSONAL_ACCESS_TOKEN=ghp_...
DAILY_BUDGET_DOLLAR_CEILING=1.50
```
