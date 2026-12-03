# Resume Bullet Format Specifications

Reference for all Claude sessions. Two distinct formats exist — one for the printable domain resumes, one for the master vault bank. Never mix them.

---

## 1. Domain / Job-Specific Resume Bullets (Printable)

Files: `Gogate_Akash_*.md` (all except Master_Vault)
Compiled by: `convert_md_to_pdf.js`

### Hard constraints (enforced by validator at compile time)
| Rule | Limit |
|------|-------|
| Words per bullet | ≤ 20 (warns above) |
| Must start with action verb | See ACTION_VERB_RE below |
| Impact score (`impact_score.js`) | Warns below `LOW_IMPACT = 25`. Replaced the old binary "must contain a digit" rule — a bare number is a weak proxy for force |
| No semicolons — connect clauses with a period or comma | Required |
| Bold `**text**` renders as **bold only** in PDF (not underlined) | Which spans get bold is decided by `bold_score.js`, see §11.1 |
| Bullet glyph `●` | 12px Arial, `left:-14px`, `top:0px` — matches body font size |

### Allowed action verbs (ACTION_VERB_RE from compiler)
built, engineered, designed, developed, implemented, architected, trained, validated, deployed, created, reduced, increased, optimized, automated, led, managed, directed, founded, scaled, collaborated, generated, improved, produced, delivered, drove, achieved, established, launched, maintained, integrated, extracted, analyzed, tested, wrote, published, earned, served, taught, coached, expanded, applied, directed

### Template
```
[Action verb] [what was built/done] achieving/via/with **[bold metric]**; [secondary keyword context]
```

### Examples (from actual domain resumes)
```
- Engineered Java/Kafka pipeline ingesting time-series satellite telemetry with **at-least-once delivery, fault-tolerant streaming**, and compliance-grade operational constraints
- Designed structured model selection experiments across scVI/scANVI/scGen; tracked via W&B; **reduced GPU computation 300%**
- Trained Random Forest on miRNA sequences achieving **95% predictive accuracy (p < 0.05)**; stratified k-fold cross-validation
- Architected failure-driven LLM self-improvement loop **outperforming ReAct by 15pp** across 5,000+ tasks; provider-agnostic serving with GitHub Actions CI/CD
```

### Rules
- **Bold** (`**`) the single most impactful metric — renders bold-only in PDF (not underlined; underline reserved for links)
- Pack domain keywords densely — ATS reads exact strings
- Drop articles (a/an/the) and filler words when space is tight
- Technical tool names matter more than prose quality
- No passive voice — action verb required at start
- One measurement minimum per bullet
- Track-specific keywords: use the ATS cluster from master vault TAILORING BRIEF for the target domain

---

## 2. Master Vault Bullets (Bank / LLM Reference — Never Printed)

File: `Gogate_Akash_Master_Vault.md`
Excluded from PDF compilation by `DOMAIN_RE` in `convert_md_to_pdf.js`

### Format: Google XYZ (FAANG-style)
```
"Accomplished [X — quantifiable outcome/impact], as measured by [Y — specific metric, benchmark, dataset size, time delta, team/lab size, coverage %, p-value, throughput], by doing [Z — complete technical implementation: every tool, library, model, algorithm, data source, API, design decision, downstream consumer, and scale context — no abbreviation]."
```

### Rules
| Rule | Detail |
|------|--------|
| Lead with outcome (X) | Most impressive fact first |
| Quantify everything (Y) | Numbers, %, time deltas, record counts, benchmark scores, p-values, team sizes, component counts |
| Exhaustive implementation (Z) | Every tool named, every design decision explained, every integration point described |
| Team/org context | Lab name, lab size, sub-team size, advisor relationships, org umbrella |
| Data scale | Record counts, sample counts, dataset sizes, hardware specs, throughput rates |
| Downstream consumers | Who uses the output, what workflow it enables |
| Hackathon/award context | Competition name, venue, award received |
| Publication context | Status, journal/venue, author role (first author / co-author), submission timeline |
| Length | As long as necessary — LLM condenses for domain resumes |

### Example
```
- Reduced satellite scheduling constraint violations across thousands of active satellites — as measured by elimination
  of hundreds of scheduling conflicts per scheduling cycle under hard real-time operational constraints — by applying
  memoization and multi-objective dynamic programming in Python across state-space representations of orbital
  feasibility windows, multi-service scheduling dependencies, and mission-objective priority hierarchies, delivering
  compliance-grade data integrity guarantees aligned with mission-critical satellite operations requirements
```

---

## 3. URL / Link Format in Markdown

All URLs in `.md` files should use proper markdown link syntax so the PDF compiler (`autoLink` + `inline` in `convert_md_to_pdf.js`) and LLMs can process them cleanly:

```markdown
[display text](https://full-url)
# or for bare GitHub links:
[github.com/AkashGogate/RepoName](https://github.com/AkashGogate/RepoName)
```

Project heading format (domain resumes use `###`, master vault uses `####`):
```markdown
### Project Name | [github.com/AkashGogate/RepoName](https://github.com/AkashGogate/RepoName) | Month Year
```

**Portfolio Website project — both links, always.** Any entry for the personal portfolio website carries
two separately linked labels next to the project name, never a bare URL and never only one of them:
```markdown
### Personal Portfolio Website | [Github Link](https://github.com/AkashGogate/Personal-Portfolio) | [Website](https://www.akashgogate.com/) | 2025 – Present
```
Canonical URLs (confirmed by Akash 2026-08-30, both verified live):
- Repo: `https://github.com/AkashGogate/Personal-Portfolio` under the text **Github Link**
- Site: `https://www.akashgogate.com/` under the text **Website**

Supersedes the older `personalportfoliowebsite.akashgogate.com` and `AkashGogate/PersonalPortfolio` pair.

---

## 4. Format Enforcement Summary

| Layer | Format | Enforced By |
|-------|--------|-------------|
| Domain resume bullets | 25-35 words, action verb start, 1+ metric, bold key stat | LaTeX (domain) or `convert_md_to_pdf.js` (JD) |
| Master vault bullets | Google XYZ, unlimited length, all detail | `BULLET_FORMAT_SPEC.md` + MASTER VAULT BULLET FORMAT section in vault |
| ATS keyword coverage | Domain-specific cluster match | `RESUMES/hiring-agent/` ATS scoring pipeline |
| URL links | `[text](https://url)` markdown format | Manual / this spec |

---

## 5. LLM Tailoring Workflow

When a new Claude session generates a domain resume bullet from the master vault:
1. Read the Google XYZ master vault bullet for the experience
2. Identify the X (outcome) and Y (metric) — these become the short bullet core
3. Extract the Z tools/technologies relevant to the target domain's ATS cluster
4. Condense to 25-35 words, start with action verb, bold the metric
5. Verify against the domain's ATS keyword cluster in vault TAILORING BRIEF

---

## 6. Line-Fill Rule (Orphan Line Prevention)

When a bullet wraps to ≥2 lines, the **last line must fill ≥60% of the line width**. A "dangling" last line with ≤3 orphan words is unacceptable.

### How to fix orphan lines
1. **Add ATS keywords + natural filler after the orphan word(s)** — preferred when ≤2 words needed
2. **Restructure: shorten line 1 to shift content down to line 2** — use when significant filling is needed
3. 25-35 word target; ±2 words acceptable to avoid orphan lines

### Examples
```
# BAD — "AI" alone on line 2:
- Built medical imaging pipeline achieving **95% accuracy** (OpenCV + scikit-learn); published peer-reviewed paper through Inspirit AI

# GOOD — "first-author" shifts break so line 2 is fuller:
- Built medical imaging pipeline achieving **95% accuracy** (OpenCV + scikit-learn); published first-author peer-reviewed paper through Inspirit AI
```

---

## 7. Leadership Section Format

ALL leadership entries must follow the **two-line dline format**:

```markdown
**Organization** — Date
*Title*  ← only if there is a title; omit this line if no title
- bullet
```

### Rules
- Use em dash `—` separator (NOT pipe `|`) → triggers dline rendering (organization left, date right)
- If there is a title: put it on a separate italic line below the organization line
- NEVER merge title into the dline: `**Org** — Title | Date` is WRONG (Image #10 format)
- NEVER use `**Org** | Date` (pipe inline): always use `—` for consistent dline layout

### Examples
```markdown
# Correct (Image #9 format):
**Princeton Racket Club** — May 2024 – Aug 2024
*Tennis Coach and Tournament Director*
- bullet

**Tennis Racket Stringing Services** — Jan 2019 – Present
- bullet

# Wrong (Image #10 format):
**Princeton Racket Club** — Tennis Coach and Tournament Director | May 2024 – Aug 2024
**Tennis Racket Stringing Services** | Jan 2019 – Present
```

---

## 8. Experience Section Format

ALL experience entries must follow the **two-line dline format** (same as Leadership):

```markdown
**Organization** — Date range
*Job Title*
- bullet
```

### Rules
- Use em dash `—` separator → triggers dline rendering (org left, date right)
- Title goes on a **separate italic line** below the org/date line
- NEVER use `### Org | Title | Date` (pipe `###` format) for experience — the parser puts title inline
- `### Name | github.com/... | Date` is ONLY for TECHNICAL PROJECTS (URL in middle part)

### Examples
```markdown
# Correct:
**Leidos** — May 2025 – Present
*Software Engineer Intern*
- bullet

**The Kendziorski Lab at UW-Madison** — Sep 2025 – Present
*Machine Learning Research Intern*
- bullet

# Wrong (### pipe format puts title inline):
### Leidos | Software Engineer Intern | May 2025 – Present
```

---

## 8.1 Return Stints at the Same Employer (exception)

When a candidate returns to the same employer for a second stint, the entries **group under one company
heading**. The company name is written ONCE, on the most recent stint. Every later stint renders as a
one-row heading: **job title left, date range right**. Never repeat the company name.

Confirmed by Akash 2026-08-19. Applies to any employer with consecutive stints, not just Leidos.

### Source `.md` (both stints written normally, most recent first)
```markdown
### Leidos | Software Engineer Intern | May 2026 – August 2026
- bullet
### Leidos | Software Engineer Intern | May 2025 – Aug 2025
- bullet
```

### Rendered result
```
Leidos                                                          May 2026 – August 2026
Software Engineer Intern
  • 2026 bullets
Software Engineer Intern                                     May 2025 – Aug 2025
  • 2025 bullets
```

### Rules
- **Most recent stint first.** It carries the company heading via `\resumeSubheading`.
- **Canonical Leidos ranges:** `May 2026 – August 2026` and `May 2025 – Aug 2025`. Source of truth is the
  Leidos block in `Gogate_Akash_Master_Vault.md`. Do not paraphrase to "Summer 2025 & Summer 2026".
- **Bullets stay separated by stint.** A bullet must describe the stint it sits under — the two Leidos
  stints use different CI systems and different components, and mixing them fabricates a system.
- **Title stays identical across stints** unless the employer actually promoted and HR would confirm it.
  See feedback.md 2026-08-19d — differing titles under one employer with identical dates read as
  fabrication under ATS dedupe. The renderer no longer requires matching titles, so this is a content
  rule, not a mechanical one.

### Implementation
`generate_latex.js:406-414`. The collapse triggers on `prev.company === e.company` alone. It renders
`\textit{\small title}` left and `\textbf{\small date}` right — title italic to match the title line of a
normal `\resumeSubheading`, date bold-small to match every other date on the page.

Cost: one row, identical to the previous company-repeating collapse. No page-fill impact.

---

## 9. Domain-Specific TECHNOLOGIES and COURSEWORK Trimming

Each domain resume keeps ONLY technologies and courses relevant to its ATS cluster. Irrelevant rows or languages are removed to free space for experience bullets.

### Source of truth
ATS keyword clusters: `vault/Gogate_Akash_Master_Vault.md` → `### ATS KEYWORD CLUSTERS BY DOMAIN`

### Rules
- **Remove entire technology rows** that don't serve the domain (e.g., Frontend/Mobile row on FinTech, Bioinformatics row merged into Clinical for HealthTech)
- **Remove languages** not evidenced in bullets for that domain (e.g., Rust, C# from AIML resumes)
- **Trim within rows** — keep only terms in the domain's ATS cluster or directly referenced in bullets
- **Coursework placement** — ALWAYS inline under Education degree entry, NOT as a separate section. Format: `\textit{Coursework:}` comma-separated on a single line inside a `\begin{itemize}[leftmargin=0.15in, label={}]` block directly inside `\resumeSubHeadingListStart`. Never use `\section{Relevant Coursework}` + `\begin{multicols}`.
- **Coursework** — 7-10 courses max; pick domain-relevant courses from master vault full list
- **Coursework format** — italic `Coursework:` label (not bold, not "Relevant Coursework:")
- **No AP courses** — use college equivalents only: AP Statistics → Probability & Statistics, AP Biology → Introductory Biology. Drop AP CS A, AP CS Principles, AP Language/Lit Composition entirely (covered by college CS courses already listed).

### Education line standard (LaTeX inline format)
```latex
\resumeSubheading
  {University of Wisconsin-Madison}{Graduating May 2028}
  {Bachelor of Science in [Degree] --- Dean's List ... --- 3.8 GPA}{}
\begin{itemize}[leftmargin=0.15in, label={}]
  \item\small \textit{Coursework:} Course1, Course2, Course3, ...
\end{itemize}\vspace{-5pt}
```
- University name: "University of Wisconsin-Madison"
- Degree line separator: `---` (LaTeX em-dash)
- Coursework label: `\textit{Coursework:}` (italic, not bold)

### Domain row assignments

| Domain | Technology rows to keep | Rows to remove |
|--------|------------------------|----------------|
| SWE_General | Languages, Backend & Systems, Frontend & Mobile, Developer Tools, Libraries & AI (trimmed) | — |
| AIML_Engineering | Languages, ML & AI, Agentic & LLM, GPU & MLOps | Frontend, heavy Backend |
| AIML_HealthTech | Languages, ML & AI + Clinical, Agentic & LLM, Backend & Systems (trimmed) | Frontend & Tools |
| CompBio_Research | Languages, ML & Statistics, Bioinformatics, Dev Tools | Frontend, heavy Backend |
| DataScience | Languages, Data & Statistics, ML & AI (trimmed) | Agentic & LLM, Backend & Systems |
| FinTech | Languages, Systems & Data, Developer Tools, Data & Analytics | Frontend & Mobile |
| HealthTech | Languages, Clinical & Health (merged w/ Bioinformatics), ML & AI, Systems | Separate Bioinformatics row |
| LLM_Agents | Languages, Models & Serving, Infrastructure | Frontend & Mobile, Bioinformatics, Clinical |
| Infrastructure | Languages, Distributed Systems, Platform & Tooling | Frontend & Mobile, ML & AI, Bioinformatics, Clinical |
| FullStack | Languages, Frontend, Backend & Platform | Bioinformatics, Clinical, ML & AI beyond LLM APIs |

### Domain coursework lists

| Domain | Courses |
|--------|---------|
| SWE | Data Structures, Advanced Algorithms, Machine Organization & Programming, Intro to Computer Engineering, Cryptography, Artificial Intelligence, Computer Science Capstone |
| AIML_Engineering | Artificial Intelligence, Deep Learning, Advanced Algorithms, Data Structures, Linear Algebra, Machine Organization & Programming, Probability & Statistics, Computer Science Capstone |
| AIML_HealthTech | Artificial Intelligence, Deep Learning, Advanced Algorithms, Data Structures, Linear Algebra, Probability & Statistics, Introductory Biology, Computer Science Capstone |
| CompBio | Introductory Biology, Probability & Statistics, Artificial Intelligence, Deep Learning, Linear Algebra, Differential Equations, Data Structures, Advanced Algorithms, Computer Science Capstone |
| DataScience | Artificial Intelligence, Deep Learning, Advanced Algorithms, Linear Algebra, Differential Equations, Probability & Statistics, Data Structures, Computer Science Capstone |
| FinTech | Cryptography, Advanced Algorithms, Data Structures, Machine Organization & Programming, Artificial Intelligence, Probability & Statistics, Linear Algebra, Computer Science Capstone |
| HealthTech | Artificial Intelligence, Deep Learning, Introductory Biology, Probability & Statistics, Linear Algebra, Differential Equations, Data Structures, Advanced Algorithms, Computer Science Capstone |
| General | Advanced Algorithms, Data Structures, Artificial Intelligence, Deep Learning, Machine Organization & Programming, Probability & Statistics, Computer Science Capstone |

---

## §10 — Page Fill Mechanism (added 2026-07-22)

**Rule:** Page fill uses only inter-entry and inter-section whitespace (vsep). Text line-height is never the fill lever.

### How binary search works
The PDF compiler runs a binary search (`--s` from 0 to 1.5) to fill the page. The `--s` variable controls ONLY:
- `.vsep-section` (before `##` section headers): `height: calc(1px + 2px*var(--s))` — 1px to 4px max
- `body line-height`: `calc(1.10 + 0.12*var(--s))` — nearly fixed; at s=1.5 max 1.28, typical convergence 1.10-1.16

`.vsep` (blank lines between entries within a section): **always `height:0`** — zero gap between entries.

At s=0 (minimum): vsep=0, vsep-section=1px, line-height=1.10
At s=1.5 (maximum): vsep=0, vsep-section=4px, line-height=1.28
Section gaps capped at ~4px max. Header-to-EDUCATION gap is always 0 (vsep suppressed inside header, header+h2 margin-top:0).

### What controls page fill
- **ADD to fill**: more bullets, longer bullets, additional entries
- **REMOVE to fit**: trim bullets, shorten bullets, remove entries
- Binary search distributes whitespace to section gaps ONLY (never entry gaps, never line-height)

### If page fill is below 100%
This means the resume content is too sparse for the target page. **Add content.** Do not expand section gaps.
A fill of 90-95% means roughly 4-6 lines of content are missing.

### What NOT to do
- Do not set explicit `line-height` in markdown
- Do not add blank lines between entries to add spacing (vsep is always 0)
- Do not try to increase section gaps to fill the page — add content instead
- Do not expand vsep-section beyond `calc(1px + 2px*var(--s))` to force 100% fill
- Header area (name + contact) is never separated from the first section by vsep — vsep is suppressed while headerOpen=true in mdToHtml()

---

## §11 — Language and Buzzword Rules (added 2026-08-08)

**LOAD THIS SECTION on every domain resume session.** These rules apply to all bullets in all domain .md source files.

### §11.1 — Bolding: graded by term significance (revised 2026-08-20)

Bolding is decided by a **term significance score**, not by category membership. Category was
the wrong axis: `**5**` is a metric and carries nothing, `**MCP**` is an acronym and carries the
whole bullet. Run `node RESUMES/bold_score.js [Domain]` to rank every bolded span in the corpus.

Four summed channels, `BOLD_MIN = 30`:

| Channel | Range | What it measures |
|---|---|---|
| Distinctiveness | 0-45 | named product (28 floor, +CamelCase/version/vendor) vs language (3) vs category (2) |
| Rarity | 0-15 | inverse frequency across distinct corpus bullets — tie-breaker only |
| Bullet load | 0-20 | share of the bullet's meaning the term carries, plus position weighting |
| Metric force | 0-30 | numeric spans: delta/percent/magnitude. Bare 1-2 digit counts hard-capped at 3 |

Rarity is deliberately weak. Bullets are replicated with light rewording across all 14 domains,
so document frequency measures how many domains reuse a claim, not how distinctive the term is.
Weighted heavily it demotes `**Kafka**` and `**Kubernetes**`, which is backwards.

**A single floor was tried at 45 and rejected on measurement (2026-08-20).** Distinctiveness pays
named technologies up to 45 and pays numeric spans nothing — `scoreTerm` zeroes that channel for
anything `isNumeric()` matches, so metric force replaces it rather than stacking. The two populations
therefore occupy different stretches of the same axis: **metrics score 31-51, names 41-71**. Raising
the single floor to 45 left **63 of 345 bullets with no bold span at all**, violating the §2 template,
because it stripped 23 metrics to reach 4 tool names. Splitting into two floors (names 45 /
metrics 35) still cost 101 spans and 12 bare bullets for little gain, and was reverted. `BOLD_MIN`
stays at 30.

**Consequences of the score (what changed from the old category rule):**
- Metrics stay bolded — `**95%**`, `**45M**`, `**1,000+**`, `**80→27 min**`, `**10,000+**`.
  The old "never bold metrics" line contradicted §2 and is withdrawn.
- Bare small counts are stripped — `**5**`, `**4**`, `**3**`, `**10**` were 100+ spans of pure noise.
- Generic language names are stripped — `Python`, `R`, `Rust`, `C++`, `SQL`, `Java`, `GLSL`.
- Bare category acronyms are stripped — `AR`, `REST`, `REST API`, `NLP`.
- Named protocols and assays survive on product identity — `**MCP**`, `**W&B**`, `**scRNA-seq**`.

**Span hygiene (independent of score):** never fuse a count into a product name. `**6 scikit-learn**`
and `**70K OpenCV**` are malformed — bold the count and the name as separate spans, or bold only one.
Never place two bold spans adjacent; they render as one solid run.

Soft cap of ~4 bold spans per bullet. Tool enumerations (`**MongoDB**, **AWS S3**, **Istio**`)
legitimately reach 5 and are not flagged.

**Reference — terms that score well (named tools, libraries, models, infrastructure products):**
- ML/AI: `**PyTorch**`, `**TensorFlow**`, `**scikit-learn**`, `**OpenCV**`, `**W&B**`, `**GPT-4o**`, `**Groq Llama**`, `**Hugging Face**`, `**MediaPipe**`, `**Raylib**`
- Databases/Systems: `**Kafka+MongoDB**`, `**MongoDB**`, `**Kafka**`, `**Docker**`, `**Kubernetes**`, `**Redis**`, `**PostgreSQL**`, `**DuckDB**`, `**Neo4j**`, `**Deepgram**`
- Dev tools: `**GitHub Actions**`  *(never `pytest` — banned corpus-wide, see §13)*
- Frameworks/Languages: `**TypeScript**`, `**React.js**`, `**FastAPI**`
- Named systems/modules: `**TransferAgent**`, `**ZaiNAr**`

**Reference — terms that score below `BOLD_MIN` and get stripped:**
- Generic language names: `Python`, `R`, `SQL`, `Java`, `C++`, `Rust`, `GLSL`, `Bash` — language names, not named products
- Technology categories: `LLM`, `NLP`, `RAG`, `CV`, `DP`, `CI/CD`, `AR`, `REST` — bold the specific model/tool instead (`**GPT-4o**` not `**LLM**`)
- Properties and compliance terms: `ACID-compliant`, `HIPAA-compliant`, `hallucination-free`, `deterministic`, `dead-letter queue`
- Bare counts with no unit or magnitude: `5`, `4`, `3`, `10`, `21`, `75` — the claim reads identically unbolded
- Outcome phrases: `outperforming ReAct`, `zero data loss`, `reproducible and auditable`

Quantities with a unit, magnitude, delta or range stay bold-worthy:
`**95%**`, `**45M**`, `**5,000+**`, `**80→27 min**`, `**3-day**`, `**10,000+**`, `**15pp**`.

### §11.2 — Banned buzzword patterns

Remove or replace the following phrases whenever they appear in bullet text:

| Banned phrase | Replace with |
|---|---|
| `at scale` (no number) | remove entirely |
| `at population scale` | specific number: `over 45M records` |
| `at ML inference population scale` | `over 45M patient records` |
| `hallucination-free` (standalone adjective) | `reproducible` or remove |
| `provider-agnostic LLM abstraction` | plain English of what was built |
| `via adapter pattern for swappable model backends` | `without code changes` |
| `zero-code model switching` | `without code changes` |
| `SQL RAG with O(log n) semantic scoring` | `**[model]** semantic search and SQL` |
| `compliance-grade` repeated in same bullet | keep once or remove second instance |
| `for compliant health technology deployment` | `for HIPAA clinical data deployment` |
| `population health governance` | `across 45M population records` |
| `NLP query interface` | `natural language query interface` |
| `embedded SQL analytics` | `analytics engine` |
| `clinical institutional knowledge management` | `institutional knowledge documentation` |
| `deterministic Python` (bolded) | `Python-based [task]` (un-bold Python) |

### §11.3 — Conjunction rule: "and" not comma for paired adjectives

When two adjectives describe outputs, connect them with `and`, not a comma:

✓ `reproducible and auditable outputs`  
✗ `reproducible, auditable outputs`

✓ `ACID-compliant and auditable outputs`  
✗ `ACID-compliant, auditable outputs`

### §11.4 — Single-sentence rule (no semicolons in bullets)

Bullets must be a single grammatical clause. No semicolons — they act as sentence breaks.

**Allowed connectors:** comma + participial phrase, `while`, `with`, `for`, `via`, `achieving`  
**Banned:** `;` mid-bullet, `. ` mid-bullet (period then second sentence)

✓ `Separated **Groq Llama** query processing from Python-based ICD-10 scoring for reproducible and auditable outputs.`  
✗ `Used **Groq Llama** to interpret queries; Python handled all ICD-10 scoring for auditable outputs.`

### §11.5 — Test for every buzzword candidate

Before including a technical term, ask: *"Would removing this phrase lose information about what was actually built?"*

- If removing it loses information → keep it
- If removing it just removes an impressive-sounding modifier → remove it

The goal is a sentence a non-engineer can parse in one read and understand what was built and why it matters.

### §11.6 — Page fill: add content, never pad existing bullets

**Target:** every resume page should have yMax ≥ 775pt (measured via `pdftotext -bbox`).

When a content edit causes fill to drop:
- **Correct fix:** Add a new bullet or new content entry to recover fill
- **Wrong fix:** Adding words to an existing bullet to force it to wrap to a second line (micro-wrap)

**Why micro-wraps are banned:**
- A bullet that barely spills 2–3 words onto a second line looks like an orphaned fragment
- It signals padding, not content
- It wastes space on a half-empty wrapped line rather than filling with real information

**What full lines look like:**
- Each bullet line should reach near the right margin (roughly 115–120 printable characters in the LaTeX column width)
- A bullet that is one clean full line is ideal — don't break it just to add height
- A bullet that genuinely needs two lines is fine if both lines are full

**Recovery protocol when fill drops below 775pt:**
1. Identify which section has room for an additional bullet (checking vault for vault-verified content)
2. Add a new bullet with real content grounded in `vault/master_resume.md`
3. Never fabricate experience — all new bullets must be vault-verified
4. Recompile and verify fill with `pdftotext -bbox`

✓ Fill short → add new vault-verified bullet  
✗ Fill short → pad existing bullet with "for consistent benchmark runs" or similar filler  
✗ Fill short → add extra words to force a 2-word wrapped second line

---

## §12 — Justification Requirement: TECHNOLOGIES, COURSEWORK, and Bullets

Every term in TECHNOLOGIES rows, every course in COURSEWORK, and every bullet must be grounded in the target domain or JD. No term earns a place by sounding impressive.

### §12.1 — TECHNOLOGIES justification test

For every term in every TECHNOLOGIES row, ask: **"Which bullet explicitly uses this technology or demonstrates this concept?"**

- If a named tool appears in ≥1 bullet → keep it.
- If a concept (e.g., Distributed Systems, Fault Tolerance) is demonstrated by ≥1 bullet → keep it.
- If no bullet cites or demonstrates it → remove it from the row.

**Concepts row is especially high-risk.** "OOP", "Agile", "Design Patterns" are generic and almost never cited in bullets. They add noise, not signal.

### §12.2 — COURSEWORK justification test

For every course in the COURSEWORK line, ask: **"Does this course appear in the domain's ATS cluster (Master Vault §ATS KEYWORD CLUSTERS) OR does it directly support a skill cited in a bullet?"**

- If yes → keep it.
- If a course is domain-relevant only for a different domain resume → remove it from this one.

### §12.3 — Audit protocol (run at JD compile time and domain recompile)

When generating or editing a resume:
1. List every TECHNOLOGIES term.
2. Scan all bullets. Highlight terms with no bullet citation.
3. Remove all uncited terms.
4. Repeat for COURSEWORK.

### Examples — Jump Trading JD resume

| Term | Justified? | Evidence |
|---|---|---|
| High-Performance Systems | ✓ | Kafka thousands/sec, ECG 60 FPS, 100+ concurrent queries |
| Fault Tolerance | ✓ | at-least-once delivery, dead-letter recovery (Leidos) |
| Distributed Systems | ✓ | Kafka→MongoDB pipeline, 5 microservices |
| Event-Driven Architecture | ✓ | Kafka is event-driven by definition |
| Data Structures | ✓ | memoized DP, O(N) spatial hashing |
| Object-Oriented Design | ✗ | zero bullet evidence — remove |
| Agile | ✗ | never cited in any bullet — remove |

### §12.5 — Keyword density ceiling (added 2026-08-19)

§12.1 governs **whether** a term may appear. This governs **how often**.

Modern ATS scores on density, context, and semantic match — not raw occurrence count. Repeating a term past its natural rate inflates density while stripping context, which *lowers* the score rather than raising it. Human reviewers reject visibly stuffed resumes outright, and a resume that clears the ATS but reads unnaturally fails at the next step.

**Rules:**
- Each important keyword should appear **2–3 times total** across the whole resume. A TECHNOLOGIES row mention plus one bullet citation already hits the target.
- **4+ occurrences of the same term reads as unnatural.** Cut back to the most load-bearing placements.
- A second bullet mention is the ceiling, not the goal. Prefer one strong bullet over two that split the same evidence.
- Never add a term solely to raise a count — that fails §12.1 before it reaches this rule.
- Terms exempted per-domain from `BANNED` (`generate_latex.js` → `BANNED_EXEMPTIONS`, see DOMAIN_LANGUAGE_SPEC §D11) are capped at **one bullet use each**. They are exempted because they are precise, not because they are free.
- Prefer keywords inside experience bullets over disconnected skills-list entries. Screening systems weight a tool tied to an outcome above the same tool sitting in a list.

---

### §12.4 — Rule summary

| Area | Test | Action if fails |
|---|---|---|
| TECHNOLOGIES term | Cited/demonstrated in ≥1 bullet | Remove from row |
| COURSEWORK course | In domain ATS cluster OR bullet-cited | Remove from line |
| Bullet concept | Would removing lose information about what was built? | Remove (see §11.5) |

---

## §13 — Formatting Bans for TECHNOLOGIES Rows

### §13.1 — Slash-joined language pairs are banned

`Linux/Bash` must always be written as `Linux, Bash` — two separate comma-separated entries.

**Why:** Linux (OS/kernel, systems skills) and Bash (scripting language) are distinct skills. Slash-joining collapses them into one ATS token, which halves keyword coverage for zero space savings.

✓ `Linux, Bash`  
✗ `Linux/Bash`

Apply to all domain .md files, JD temp files, and Master Vault TECHNOLOGIES rows.

### §13.2 — Category labels do not belong in Technologies rows

`CI/CD` is a category label (§11.1), not a named product. When a specific CI/CD tool (e.g., `GitHub Actions`) already appears in the row, remove the generic `CI/CD` label — it is redundant and signals padding.

✓ `GitHub Actions, Git`  
✗ `GitHub Actions, CI/CD, Git`

Exception: If `CI/CD` is the most specific thing you can say (no named tool cited in any bullet), it may stay. But the goal is always to name the actual tool.

### §13.3 — `pytest` is banned everywhere, with no exemption

`pytest` must never appear in any resume, in any domain, in any section — not in a bullet, not in a TECHNOLOGIES row, not bolded, not plain. It is on `BANNED` in `generate_latex.js`, excluded from `BANNED_EXEMPTIONS`, and stripped from generated Technologies rows by `generate_jd_md.js`.

Substitute by naming the *outcome* in TECHNOLOGIES and the *delivery mechanism* in the bullet:

✓ TECHNOLOGIES: `Integration Testing`, `Unit Testing`  
✓ Bullet: `via **Docker** & **Kubernetes** CI/CD`, `via **GitHub Actions**`  
✗ `via **pytest**`, `pytest suites`, `pytest, unit testing`

Rationale: a test-runner name is the least differentiating item a backend resume can list — every Python codebase uses one. The coverage number and the infrastructure that produced it carry the signal.

---

## §14 — Factual Tool-Role Construction

Every tool name in a bullet must be accompanied by a grammatically accurate description of its role. The preposition "on" implies the noun is a data substrate, NOT a co-processor tool.

### §14.1 — Banned: tool used as substrate

✗ `via **scikit-learn** on **OpenCV** dermoscopic images` — "on OpenCV" implies OpenCV is a type of image  
✓ `via **scikit-learn** with **OpenCV** preprocessing on dermoscopic images` — OpenCV's role (preprocessing) is explicit

### §14.2 — Review checklist for every bullet listing two tools

Ask for each tool:
1. What did this tool **actually do** in the work?
2. Is that role visible from the grammar in the bullet?
3. Could a reader misread the tool as a type of data or an unrelated modifier?

If the answer to (3) is yes → rewrite to make the tool's function explicit.

### §14.3 — Common misuse patterns

| Pattern | Problem | Fix |
|---|---|---|
| `via ToolA on ToolB images` | ToolB reads as image type | `via ToolA with ToolB preprocessing on images` |
| `using ModelA on DatasetB` | ToolB OK if it IS the dataset | OK when DatasetB is an actual dataset name |
| `ToolA and ToolB for X` | Role of each unclear | `ToolA for [role] and ToolB for [role] achieving X` |

---

## §15 — Use "&" Instead of "and" in Bullet Content

In all bullet text (not prose or headers), write `&` instead of `and` between items in lists or coordinating pairs. Saves ~2 characters per occurrence; compounds across a full resume.

**Applies to:** all `Gogate_Akash_*.md` files (domain resumes, JD temp). Not to headers, section titles, or prose descriptions outside bullet context.

✗ `via batching and memory layout in PyTorch and TensorFlow`  
✓ `via batching & memory layout in **PyTorch & TensorFlow**`

✗ `for reproducible and auditable outputs`  
✓ `for reproducible & auditable outputs`

**LaTeX safety:** `escapeTex()` in `generate_latex.js` escapes all `&` → `\&` before compilation. No LaTeX errors.

**Existing evidence:** `W&B` already compiled correctly in all domain resumes. Rule extends the same pattern everywhere.

---

## §16 — Micro-Wrap Rule: No Orphaned Stub Lines

A **micro-wrap** occurs when the final line of a multi-line bullet fills less than **50% of text block width**. This creates visual clutter — an orphaned stub dangling below the main content.

**Precise measurements (measured from compiled PDFs):**
- Text block width: **539.51pt**
- Full line capacity: **~100–120 plain chars** (bold chars count ~10% wider than regular)
- Stub threshold: any wrapped line with fill < **50%** (~55 chars equivalent) is a micro-wrap
- Full line threshold: fill > **80%** (~86+ chars) — used to confirm preceding line is full

Common single-word stubs: "WER.", "wayfinding.", "navigation.", "ingestion.", "indexing.", "importance.", "min." — all clear violations.

### Detection (authoritative method)

Run `pdftotext -bbox <file>.pdf -` and parse word bounding boxes:
1. Group words by y-band (3pt tolerance) to reconstruct lines
2. For each line: compute fill = (xMax − xMin) / 539.51
3. Flag any line with fill < 50% that is preceded within 15pt by a line with fill > 80%

**Do NOT flag:** bullet marker symbols (•, |), job title lines, skills section continuation lines — these are structural, not bullet content.

### Fix strategies (in priority order)

**1. Trim to 1 line** — Shorten the bullet to fit cleanly on one line. Remove trailing context, labels, or redundant phrases. Preferred for tech-domain bullets (12–28 words, 1–2 lines per §D rules). After trimming, adjust `topmargin` to restore 784.9–785.1pt yMax (each line removed ≈ 9–12pt; make topmargin **less** negative to push content down).

**2. Expand line 2 to ≥50% fill** — Add a real clause (scope, dataset name, metric, follow-on result) so line 2 reaches ≥55 chars. Do NOT use semicolons or filler — every added word must carry information. Preferred for academic-domain bullets (CompBio_Research, HealthTech: 28–45 words, 2–3 lines). Zero page height change.

**3. Split into two bullets** — Only if the bullet contains two genuinely distinct ideas that each stand alone with action + tool + result.

### Page fill constraint

Shortening a 2-line bullet to 1 line saves ~9–12pt per line. Domain resumes must stay in **784.9–785.1pt** yMax range. If you trim bullets (strategy 1):
- Recompile and measure new yMax with `pdftotext -bbox`
- Adjust `\addtolength{\topmargin}{Xin}` — make it **less negative** (or positive) to shift content down and restore fill
- Rule: 1pt topmargin change = 1pt yMax change; more positive topmargin = higher yMax

Never adjust topmargin in the wrong direction (more negative = lower yMax).

### Domain-specific behavior

- **Tech domains** (SWE, AIML, DataScience, FinTech, CompBio_Industry, HealthTech_Industry): prefer trimming to 1 line (§D rules: 1–2 lines max)
- **Academic domains** (CompBio_Research, HealthTech): prefer expanding line 2 (§D rules: 2–3 lines expected)

### Examples

✗ Micro-wrap — "WER." orphaned at ~9% fill:  
`Built offline voice-to-CoT pipeline for Android ATAK: whisper.cpp on-device ASR, 100% CoT classification, ~5% WER.`

✓ Fixed by trimming to 1 line:  
`Built offline **whisper.cpp** ASR for **Android ATAK** at **100%** CoT classification & **~5%** WER.`

✗ Micro-wrap — "wayfinding." orphaned at ~13% fill:  
`Earned 2nd place among 50+ teams at TEL Ideathon via ZaiNAr sub-meter positioning & AR for airport wayfinding.`

✓ Fixed by removing "at TEL Ideathon" (–4 words):  
`Earned **2nd place** among **50+** teams via **ZaiNAr** sub-meter positioning & **AR** for airport wayfinding.`

Note: this pair illustrates width only. Both versions violate §20 (vendor name printed as if it were the work). The shipped bullet is the §20 version.

---

## §17 — JD Resume Creation Rules

These rules apply to every resume generated by `generate_jd_application.js` and `recruiter_reengagement.js`. They also inform how to strengthen domain resumes when adapting them for a specific JD.

### §17.1 — JD Extraction First

Before writing a single bullet, extract three lists from the JD:

1. **Hard skills** (tools, languages, frameworks listed in requirements)
2. **Soft outcomes** (phrases like "drive impact", "own the system", "ship at scale")
3. **Tone signal** (terse/systems = SWE, rigorous/methodology = Research, compliance/risk = FinTech)

Map each hard skill to a vault bullet. Flag any required skill with no vault match — do not hallucinate coverage.

### §17.2 — Mirror JD Language Exactly

Use the company's exact phrasing in bullets where the experience is real. If the JD says "distributed systems at scale" and the vault has a Kafka+MongoDB pipeline with throughput numbers, the bullet leads with the JD's framing — not a generic restatement.

Never: fabricate a skill, invent a metric, or claim a technology that does not appear in the vault.

### §17.3 — Keyword Match Scoring (80%+ target)

Before finalizing, score keyword coverage:
- List every high-priority JD term (skills section + first 3 job description bullets)
- Count how many appear in the resume bullets or TECHNOLOGIES row
- Target: ≥80% of high-priority terms covered
- Missing terms: either find a vault bullet that can be reframed to cover it, or note the gap explicitly — never stuff keywords without real backing

### §17.4 — Google XYZ for Every JD Bullet

Each bullet must satisfy:
- **X** — what changed or was accomplished (required)
- **Y** — by how much, measured how (required; a number, %, or p-value)
- **Z** — how it was done, which tool, which method (required)

If a vault bullet is missing Y or Z, use adjacent vault context to fill it. If genuinely unknown, keep the bullet but flag it as metric-weak.

### §17.5 — 10-Second Hiring Manager Test

After writing: scan the resume top-to-bottom in 10 seconds. The single biggest metric for each employer/project must be visible at that scan speed. If the most impressive number is buried at the end of a long clause — restructure the bullet to lead with it.

### §17.6 — 6-Second Recruiter Test

Recruiter scans and sorts: yes / maybe / no. Apply this test to the full resume:

- Does each section immediately signal the right domain?
- Is the most impressive metric in the first third of the longest bullet?
- Are there ≥3 recognizable JD-matching terms per section?

If any section would sort to "maybe" or "no" — rewrite that section first before adding more content.

### §17.7 — ATS Pre-Scan

Before the human tests, every JD resume passes an ATS keyword scan:
- Every top-10 JD keyword must appear in bullets or TECHNOLOGIES (not just TECHNOLOGIES)
- Tools that appear only in TECHNOLOGIES but never in a bullet are invisible to many ATS systems — add a bullet
- Avoid keyword stuffing: if a tool appears 4+ times in 6 bullets, reduce and rely on TECHNOLOGIES row for the remainder

### §17.8 — JD Dissection: Translating Expectation Bullets to Resume Bullets

For each JD requirement bullet:
1. Parse the verb: what must the candidate *do* (build, analyze, own, lead)?
2. Parse the noun: what is the *target* (system, model, pipeline, process)?
3. Parse the scope: what is the *scale* (users, records, teams, uptime)?
4. Find the closest vault entry for each parsed triple (verb, noun, scope)
5. Rewrite using JD's verb + vault's noun + vault's metric

Example:
- JD: "Own distributed ML training pipelines serving 10M+ users"
- Vault: "Reduced scRNA-seq runtime 80→27 min via PyTorch DataLoader optimization across 4 architectures"
- JD Resume bullet: "Optimized **PyTorch** distributed training pipeline cutting runtime **80→27 min** across **4** model architectures."

Keep existing JD dissection rules from prior sessions — this section extends them, does not replace them.

---

## §18 — Line Width Cap and Second-Line Fill (added 2026-08-30)

Supersedes the fill targets in §6 (≥60%) and §16 (≥50%). Those remain the **hard violation floors**; the numbers below are the **targets**.

### Measured constants (rendered PDFs, 2026-08-30)
- Body line box: **530.2pt** — text starts at xMin 52.8, right margin at 583.0
- Plain lowercase text averages **4.33pt/char**
- Bold premium: identical 68-char text renders **294.6pt plain vs 340.7pt bold = 15.7% wider**
  (§16's "~10% wider" is superseded by this direct measurement)

### One-line bullets
- **Hard cap: eff ≤ 120.** `audit_resumes.js` errors above this (`wrapCap`).
- **Working target: eff ≤ 114.** Author to 114, not 120.

The 6-point gap is not caution, it is measured. A bullet at eff **119.3** fits with 7pt clearance; a bullet at eff **116.5** carrying 18 bold chars plus digits **wrapped**. `effWidth` counts characters and cannot order bullets by rendered width, because digits, capitals and bold run wider than the lowercase-heavy average the formula assumes.

### Two-line bullets (academic domains only — CompBio_Research, HealthTech)
- **Line 2 target fill: 75–80%** of the 530.2pt box.
- Below **50%** is a §16 micro-wrap violation (hard).
- Above **~93%** risks spilling to a third line.

**Do not set the target from `eff`.** The character estimate systematically understates line-2 fill, because line 1 never packs to exactly the cap. Measured example: bullets whose eff predicted 66–78% fill actually rendered at **84–93%**.

### Verification is by render, never by heuristic
`audit_resumes.js` validates its own formula, not the PDF. It reported **0 WRAP errors** on a build where **7 of 14 resumes had silently become 2 pages**.

Authoritative check, run after EVERY batch of bullet edits:
```bash
node generate_latex.js --all && python3 check_render.py
```
`check_render.py` reads page count, wrapped bullets, and line-2 fill straight from the compiled PDFs.

### TECHNOLOGIES rows — never edit without explicit approval
Tech rows are a curated list where both inclusion and exclusion are deliberate (see §9, §12, §13, §19). `TECH_DUP` and `TECH_ROW_LONG` are advisory signals about curation, not defects. Never edit a TECHNOLOGIES row to satisfy an audit warning. `C` alongside `C++` is intentional. Audit and report them; change them only when the user asks.


### §18.1 — Headroom is not an obligation (added 2026-08-30)

A bullet under the working target is **not** a defect. Expand it only when the vault offers detail that carries real meaning: a measured figure, a named system, a constraint, a design decision. If nothing vault-backed is worth the space, leave the bullet short.

Never pad to hit a character count. Filler to reach a target is worse than a short bullet, because it dilutes the claim and burns the reader's attention on nothing. `SHORT` in `audit_resumes.js` is advisory for exactly this reason — it flags headroom, not a fault.

Corollary: never invent, infer, or soften a fact to fill space. If the only way to reach the target is to add something not in the vault, the bullet is already the right length.


---

## §19 — TECHNOLOGIES Justification and Micro-Wrap (added 2026-08-30)

### §19.1 — The justification test is a disjunction, not §12.1 alone

A term earns its place if **either** holds:
1. **§12.1** — a bullet names it, or demonstrates the concept
2. **§9** — it appears in the domain's ATS keyword cluster (`Gogate_Akash_Master_Vault.md` → `### ATS KEYWORD CLUSTERS BY DOMAIN`)

Testing §12.1 alone reports roughly twice the real violations. Measured 2026-08-30: bullet-citation alone flagged 55 terms; adding the §9 cluster test cut it to 45; fixing aliases and the §13.1 `Bash` mandate brought it to 33 of 360.

**Aliases count as citations.** `W&B` in a bullet justifies `W&B` in a row. `Random Forest` justifies `Scikit-learn`. Match on the alias before declaring a term uncited.

**The domain → ATS-cluster mapping is a judgement call and is the single biggest lever on the result.** Mapping `CompBio_Research` to the CompBio cluster alone flags `PyTorch` and `NumPy`; including the AI/ML cluster clears them. State the mapping used whenever reporting counts.

**Known rule conflict — `Bash`.** §13.1 mandates writing `Linux, Bash`, but `bash` appears in no ATS cluster and no bullet, so §9 and §12.1 would strip it from 12 resumes. §13.1 wins: `Bash` is exempt from the justification test.

**Two remedies, not one.** §12.1 permits removing the term *or* citing it in a bullet. For work actually done, cite it — removing real evidence to satisfy an audit is backwards.

### §19.2 — Micro-wrap applies to TECHNOLOGIES rows

A category row that spills a sliver onto a second line wastes vertical space exactly as a bullet stub does. Same 50% floor as §16.

> **SCOPE: this fix ladder is for TECHNOLOGIES rows ONLY. Never apply it to bullets.**
> Bullets use the §16 ladder (trim to one line → expand line 2 → split into two bullets).
> The two are deliberately opposite in direction, because the unit differs: a tech row is a
> list whose unit is an interchangeable term, so removing one costs a keyword and nothing
> else. A bullet is prose with a 25–35 word target whose unit is a clause, so removing words
> destroys the claim. **Never "drop the least influential term" from a bullet.**

**Fix a TECHNOLOGIES row by, in order:**
1. **Abbreviate a long term** — preferred, loses nothing
2. **Drop the least influential term** — prefer one already failing §19.1
3. Never drop 3+ terms to collapse a row; that is a content decision for the user

**Fix a BULLET by the §16 ladder instead:**
1. **Trim to one line** — preferred on tech domains
2. **Expand line 2 to the §18 target (75–80%)** — preferred on academic domains (CompBio_Research, HealthTech)
3. **Split into two bullets** — only when it holds two genuinely separate ideas

Trimming a bullet to one line changes page fill; see §16's page-fill constraint and re-measure `yMax` before shipping.

**Canonical abbreviation:** `Weights & Biases` → `W&B`. Bullets already render `W&B`, so this is consistent, and it saves 13 characters per row. Applied corpus-wide 2026-08-30.
Also: `EHR Integration (HL7/FHIR)` → `EHR (HL7/FHIR)`.

### §19.3 — Abbreviations must not destroy the ATS token

`Computer Vision` → `CV` shortens a row, but on a resume `CV` reads as *curriculum vitae* and an ATS scanning for "computer vision" no longer matches. Applied 2026-08-30 at the user's explicit request; flagged as a live tradeoff. **Default: do not abbreviate a term that is itself an ATS keyword.** Prefer citing it in a bullet to satisfy §12.1.

### §19.4 — Verification tool

```bash
node generate_latex.js --all && python3 check_tech_wrap.py
```
`check_tech_wrap.py` reads the rendered PDFs and reports every TECHNOLOGIES row wrapping to a second line, flagging any under 50% fill. Character counts do not predict this — measure the render (§18).

### §19.5 — Scope discipline when editing rows

A global find-and-replace across TECHNOLOGIES rows will over-apply. On 2026-08-30 removing `Statistical Modeling` from three flagged resumes also stripped it from `DataScience`, where it is the **first term in the Data Science ATS cluster**, plus two CompBio resumes and FinTech. Restore from backup and re-apply per-file. **Always diff the category rows against a backup after editing and confirm the change set matches the intended file list exactly.**

---

## §20 — No Jargon: Name the Application, Not the Vendor (added 2026-09-04)

A reader outside the project must understand what was built, for whom, and to what effect, without knowing any proper noun in the bullet. A bullet fails §20 if removing a vendor or product name leaves the reader unable to say what the work did.

### §20.0 — SCOPE GATE: apply §20 only to purchased capability (added 2026-09-04)

**§20 is narrow. Apply it only when a named third-party product performs the achievement itself.** It does NOT apply to technologies the candidate wrote code in, ran, or operated. Over-applying §20 strips ATS keywords and is a worse error than the jargon it fixes.

**The test — did you wield it, or did it do the thing?**

| Named thing | Verdict | Reason |
|---|---|---|
| Languages: `C#`, `C/C++`, `Python`, `Rust`, `Java`, `TypeScript`, `SQL`, `Bash` | **Exempt** | Candidate wrote the code |
| Frameworks/libraries: `PyTorch`, `React.js`, `FastAPI`, `Raylib`, `GLSL` | **Exempt** | Candidate wrote against the API |
| Infrastructure operated: `Kafka`, `Kubernetes`, `Docker`, `Redis`, `MongoDB`, `Neo4j`, `GitLab` | **Exempt** | Candidate configured and ran it |
| Runtimes/tools embedded: `whisper.cpp`, `Deepgram`, `Android ATAK` | **Exempt** | Candidate integrated it into a system they built |
| Vendor products supplying the result: `ZaiNAr`, `SGA AR` | **§20 applies** | The product produced the outcome; candidate designed an application on top of it |

`Reduced scRNA-seq pipeline runtime **80→27 min** via **PyTorch** DataLoader optimization` is CORRECT as written. `via **PyTorch**` is fine because the optimization is the candidate's. Do not reframe it.

`via **ZaiNAr** through-wall sub-meter positioning` fails, because the positioning is ZaiNAr's, not the candidate's.

**If unsure, the bullet is exempt.** §20 rewrites carry keyword-loss risk; leave the bullet alone and flag it rather than reframing on suspicion.

### §20.1 — Vendor names are not achievements

Do not print a **§20.0 purchased-capability** company, platform, or product name in the position where the work belongs. A vendor name in that slot reads as if the candidate built the vendor's technology.

✗ `Won **2nd place** among **50+** teams via **ZaiNAr** through-wall sub-meter positioning & augmented reality wayfinding.`
Reader cannot tell what was built. "ZaiNAr through-wall sub-meter positioning" parses as a technique the candidate invented. It is a purchased capability.

✓ `Won **2nd place** among **50+** teams designing **AR** airport wayfinding to locate wheelchair passengers within **1 meter**.`
The work (AR wayfinding), the setting (airport), the user (wheelchair passengers), and the effect (located within 1 meter) all survive without any vendor name.

Keep a vendor name only when it is the ATS keyword the JD asks for, and then frame it as a dependency: `built X on **Vendor**'s Y`, never `via **Vendor** Y`. **This reframing applies ONLY to §20.0 purchased-capability vendors.** Never apply it to a language, framework, library, or tool the candidate wrote code in or operated — `via **PyTorch**`, `in **Rust**`, `on **Kafka**` are all correct and stay untouched.

### §20.2 — Spec language is jargon unless it carries the outcome

Drop capability descriptors that describe the vendor's hardware rather than the result. "through-wall", "beacon-free", "5G-derived" are vendor spec sheet terms. Replace with the number a reader can act on: `within **1 meter**` beats `sub-meter through-wall positioning`.

### §20.3 — Every bullet names a beneficiary where one exists

If the work served identifiable people, name them. "wheelchair passengers" is worth more than "accessibility use cases". Abstraction into category nouns is the most common jargon failure in this vault.

### §20.4 — Checklist

Before shipping any bullet, strike every proper noun and read what remains:
1. Can a non-specialist say what was built? If no, rewrite.
2. Is a **§20.0 purchased-capability vendor** occupying the verb's object slot? If yes, move it behind `on`/`built on`, or cut it. If the name is a language, framework, library, or operated tool, skip this step.
3. Is there a spec adjective that could be a number instead? Replace it.
4. Is there a real beneficiary hidden behind a category noun? Name them.

### §20.5 — Binding term table (added 2026-09-04)

Print-layer substitutions. Evidence in `Gogate_Akash_Master_Vault.md` keeps the exact technical name; the printed bullet uses the right column.

| Vault term | Print as | Scope |
|---|---|---|
| `W&B` | **Weights & Biases** | all domains, always spelled out |
| `ReAct` | **Reasoning & Acting** | all domains. Does NOT affect **React.js** |
| `Cytoscape.js` | **interactive graph visualization** | in bullets. May stay by name in a skills row |
| `45M ... records` | **45M federal claims records** | all domains. Source CMS/MEPS |
| `300% GPU reduction` | **300% GPU decrease** | all domains |
| `scRNA-seq` | **single-cell genomics** | non-bio domains only |
| `ICD-10` | **ICD-10 diagnosis** | non-bio domains only |
| `glioblastoma` | **brain cancer** | non-bio domains only |
| `AmortizedLDA` | spell out or generalize | non-bio domains only |

**Bio domains** (print as-is): `CompBio_Research`, `CompBio_Industry`, `HealthTech`, `HealthTech_Industry`, `AIML_HealthTech`.
**Non-bio domains** (translate): everything else, including `DataScience`, `AIML_Engineering`, and `LLM_Agents` — an ML reader knows `AmortizedLDA` but not `scRNA-seq`, and a data scientist knows neither.

Every substitution here is width-bearing. `Weights & Biases` adds 12 characters, `single-cell genomics` adds 11, `45M federal claims records` adds 16. Re-measure eff against §18 after applying, and free the width from elsewhere in the bullet rather than exceeding the cap.

### §20.6 — Verb variety and semantic fit (added 2026-09-04)

**No action verb may repeat inside a single resume entry.** An entry is one job or one project, not the whole section: two separate Leidos internships are two entries, and each may use `Engineered` once. Before this was enforced, `Built` opened 12 bullets on one resume and 8 on several others.

Every verb comes from `resume_rules.js ACTION_VERBS`. `Rendered` is the one accepted exception, on the GPU draw-call bullet, where it is the precise verb and no listed synonym says the same thing.

**Semantic constraints that override variety.** Variety never justifies a wrong word:

| Verb | Use for | Never use for |
|---|---|---|
| `Wrote` | code, tests, tracking logic | a pipeline, agent, engine, or platform |
| `Trained` | model training | anything else; do not swap it out for variety |
| `Deployed` | something actually put into production | a personal or course project |
| `Produced`, `Launched` | a shipped artifact or release | an engine, pipeline, or layer |
| `Screened` | selecting among candidate models | fine-tuning or adapter training |

**Resolve a section's verbs as an assignment, not greedily.** Swapping one bullet at a time creates a new collision with the bullet you already passed. Collect every bullet in the entry, build each one's candidate list (original first, then semantic alternatives that still fit §18 width), then assign most-constrained-bullet-first. A greedy left-to-right pass needed five rounds here and still left conflicts; the assignment pass cleared them in one.

**Width is part of the candidate test.** `Built` is 5 characters and `Implemented` is 11. A bullet already near the cap may have only the short verbs available, which is why the candidate list is filtered by measured eff before assignment, not after.

