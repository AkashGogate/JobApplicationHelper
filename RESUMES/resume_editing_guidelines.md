# Resume Editing Guidelines

Apply ALL of the following every time the resume markdown is changed.

---

## Part 1 — Existing Vault Constraints (always active)

1. **Never invent experience.** Only use terms listed in a bullet's `[VAULT NOTE]` or directly derivable from the described work.
2. **Never change overall layout** — content edits only (no section reorder, no new sections).
3. **Never modify vault markdown with fabricated content.** User-authored personal data only.
4. **Never recalibrate ATS keyword clusters** to make scores look better — improve resume content instead.
5. **Gap hard limits** (cannot be claimed without real experience):
   - `portfolio`, `trading`, `market data`, `financial modeling`, `bloomberg`, `derivatives`, `sharpe ratio`, `monte carlo`, `alpha` — FinTech quant vocabulary not in Akash's experience
   - `epic`, `cerner`, `dicom`, `snomed`, `loinc`, `telehealth`, `remote monitoring` — clinical IT vendor terms not in Akash's experience
   - AWS / GCP / Azure — no production public cloud work; do not fabricate
6. **ATS Keyword Clusters** in `hiring-agent/domain_keywords.py` and the vault's `### ATS KEYWORD CLUSTERS BY DOMAIN` section are the scoring targets. Optimize content toward those terms using real work only.
7. **Per-bullet vault notes** govern which ATS terms each bullet may claim. Read `[VAULT NOTE]` blocks before touching any bullet.

---

## Part 2 — JD-Tailoring Prompt (apply when editing against a specific job description)

### Step 1 — Language Extraction
> Extract the company's exact language for skills, outcomes, and traits. Rank by importance. Map each to the closest bullet point. Highlight any gaps.

### Step 2 — Bullet Rewrite
> Ask up to 3 clarifying questions if needed, then rewrite bullets using the company's exact language without fabricating anything.
> - Each bullet must be **< 20 words**
> - **Metric-driven and high-impact**
> - Use **Google XYZ format**: Accomplished [X] as measured by [Y] by doing [Z]
> - Show **before and after** for every changed bullet

### Step 3 — ATS Score
> Score the resume against the JD using keyword match, skills, outcome, and role fit.
> - List missing high-priority terms
> - Flag weak bullets
> - Tell exactly how to reach **80%+ match rate**
> - Act as ATS parser first: extract every keyword, skill, and requirement the system will scan for. Rewrite bullets to mirror that language naturally. Score before/after match rate. Flag any keyword stuffing that would feel forced to a human reviewer.

### Step 4 — Hiring Manager 10-Second Test
> Act as a hiring manager reviewing the resume for 10 seconds. Would you interview this candidate and why?

### Step 5 — Recruiter Pile Test
> Act as an internal recruiter who just received 200 resumes for this role. You have 6 seconds per resume. Say exactly why this resume goes in the **yes / maybe / no** pile — then rewrite it if necessary to land in the yes pile every time.

---

## Part 3 — Bullet Format Standard

All resume bullets must follow **Google XYZ format**:
> *Accomplished [X] as measured by [Y] by doing [Z]*

- **X** = the outcome or result
- **Y** = the metric that proves it
- **Z** = the action / method used

Bullets must be:
- Under 20 words
- Metric-driven (numbers, %, scale, latency, accuracy, records, etc.)
- Start with a strong past-tense action verb
- No fabricated metrics — use real numbers from the experience

---

## Workflow When Given Resume + JD

1. Run Part 1 constraints check first — flag any gap violations before touching anything
2. Apply Part 2 Steps 1–5 in order
3. Ensure every rewritten bullet passes Part 3 format check
4. Run `domain_ats.py` before/after to show score delta

---

## Part 4 — The Stretch Principle (Derive, Don't Invent)

The goal is maximum legitimate representation of real work — not minimum. Every bullet should claim the full domain vocabulary the work genuinely supports, even if that exact phrase doesn't appear in the vault bullet.

### What "stretching" looks like in practice

**Terminology mapping (always OK):**
- Kafka+MongoDB pipeline with at-least-once delivery → can be described as "fault-tolerant distributed systems," "event-driven architecture," "scalable data infrastructure" — all direct derivations of what was built
- scRNA-seq pipeline with DataLoader batching → "ML infrastructure optimization," "computational genomics pipeline engineering" — legitimate
- LLM-as-judge harness scoring quality dimensions → "LLM evaluation methodology," "AI benchmarking infrastructure" — legitimate

**Domain inference (OK when the underlying work directly supports it):**
- Built a satellite scheduler with hard real-time constraints → can speak to "latency-sensitive systems," "real-time constraint satisfaction," "deterministic algorithmic guarantees" — the work involves all of these
- Validated reproducibility across 3 model architectures for a clinical genomics paper → can frame as "reproducible ML research methodology," "cross-architecture evaluation" — this is what that work is
- Achieved 95% accuracy with stratified k-fold and p < 0.05 → can speak to "statistically rigorous ML evaluation" — that's what cross-validation + significance testing is

**Connection-making for application questions (OK):**
- Question asks about "cross-functional collaboration" → draw on the 10-person Kendziorski Lab team spanning computational biologists and clinicians — the collaboration is real, the cross-functional nature is real
- Question asks about "debugging a production system" → draw on Kafka pipeline fault-injection testing and dead-letter queue debugging — the debugging work is real
- Question asks about "working under pressure / tight deadlines" → draw on operational real-time constraints context from Leidos satellite scheduler — the constraint-driven context is real

### What "stretching" is NOT (never cross these lines)

- **Claiming tools not used:** never say AWS production, GCP, Azure unless they appear in the vault
- **Inflating metrics:** if the vault says "hundreds of conflicts eliminated," never write "eliminated 500+ conflicts" — the exact number is unknown
- **Escalating publication status:** the Nature Bioinformatics paper is targeting submission, not published — never describe it as published
- **Claiming team ownership not in the vault:** if Akash contributed to a component, don't say he "led" or "owned" the full system
- **Inventing outcomes:** sub-second latency is measured and in the vault; a hypothetical throughput improvement is not
- **Banned term adjacency:** even if the work *sounds like* financial modeling, if it's not literally that work, the term doesn't apply

### The test

> "Does the actual work described in the vault — tools, outcomes, scale, team context — legitimately support this framing?"

If yes: use it. If you're unsure: use the most conservative accurate framing. If no: drop it.

This applies to bullet rewrites, ATS keyword insertion, bio blurbs, and application question answers equally.
