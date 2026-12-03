# Domain Language & Bullet Structure Specification

**Purpose:** Reference for structuring bullets when creating or editing domain resumes. Each domain has a distinct reader type, vocabulary register, and bullet length target. Apply domain rules first, then BULLET_FORMAT_SPEC on top.

---

## Universal Structure (all domains)

```
[Action Verb] [bold Tech/Tool] [Metric] via [Mechanism] [Outcome/Context]
```

- Action verb always first — never passive voice
- Bold only: named tools, frameworks, languages, model names, architecture names
- Metric always present (bold if key): numbers, %, ratios, latency, throughput
- One clause per idea — no compound sentences joining unrelated actions
- "&" not "and" in bullet content (§15)

---

## §D1 — SWE General

**Reader:** Software engineering recruiter / SWE hiring manager. Scans for stack, scale, and velocity. Spends <3 seconds per bullet.

**Register:** Terse, systems-engineering, production-focused. No clinical, research, or financial language.

**Bullet length:** 12–22 words (always 1 line if possible; 2 lines max)

**Dominant verbs:** Engineered, Built, Implemented, Designed, Eliminated, Reduced, Optimized, Architected, Automated

**Vocabulary to prefer:**
- Systems: pipeline, throughput, latency, dead-letter queue, retry backoff, event-driven
- Scale: N active X, thousands/sec, N components, N+ records
- Correctness: deterministic, validated, dead-letter recovery

**Vocabulary to ban:** clinical, HIPAA, p<0.05, glioblastoma, genomics, compliance-grade, actuarial, population health

**Bullet structure examples:**
```
Engineered Kafka+MongoDB pipeline at thousands of events/sec with dead-letter queue recovery.
Eliminated 200+ satellite conflicts via Python memoization & DP across 1,000+ active satellites.
Implemented Rust microservice for satellite scheduling validation across 5 components.
```

**Notes:**
- Lead with system impact (conflicts eliminated, runtime reduced) not process (built a thing that...)
- Avoid methodology depth — state what was done and the scale/result only
- Coursework: systems-focused (Advanced Algorithms, OS, Big Data, Cryptography)

---

## §D2 — AIML Engineering

**Reader:** ML engineer / applied research engineer. Familiar with training pipelines, benchmarks, architecture tradeoffs. Scans for model names, benchmark numbers, infrastructure.

**Register:** Technical, architecture-forward, experiment-driven. Mix of ML and systems engineering.

**Bullet length:** 18–28 words (1–2 lines)

**Dominant verbs:** Optimized, Trained, Validated, Architected, Built, Engineered, Analyzed, Achieved

**Vocabulary to prefer:**
- Models: PyTorch, scVI, scANVI, scGen, AmortizedLDA, Random Forest, Decision Tree, SVC
- Metrics: accuracy, F1, precision/recall, latency, pp improvement, convergence
- Infrastructure: W&B, experiment tracking, Docker, Kubernetes, GitHub Actions, CI/CD
- Methodology: stratified split, k-fold CV, hyperparameter tuning, LLM-as-judge

**Vocabulary to ban:** clinical outcomes, patient, HIPAA, compliance-grade, actuarial, comorbidity, population health (keep in AIML_HealthTech)

**Bullet structure examples:**
```
Optimized PyTorch DataLoader across scVI, scANVI, scGen, AmortizedLDA, cutting runtime 80→27 min.
Validated convergence across all 4 architectures with W&B for reproducible hyperparameter comparison.
Achieved 95% skin cancer F1 via Decision Tree over SVC, KNN, LogReg, & K-Means using precision/recall & stratified split.
```

**Notes:**
- Model names always bold
- Benchmark comparisons (outperformed ReAct 15pp) valued highly
- Can include p<0.05 if result is a published benchmark
- Methodology details OK at moderate depth — 1 clause, not full protocol

---

## §D3 — CompBio Industry

**Reader:** Biotech/pharma hiring manager or computational biology lead. Biology-literate, values ML rigor, wants industry-production framing.

**Register:** Biology domain vocabulary + statistical rigor + industry production context. Not deeply academic.

**Bullet length:** 18–26 words (1–2 lines)

**Dominant verbs:** Analyzed, Trained, Validated, Engineered, Built, Reduced, Designed

**Vocabulary to prefer:**
- Biology: scRNA-seq, glioblastoma, miRNA, genomics, biomarker, ISIC/HAM10000, dermoscopic
- Stats: p<0.05, F1-scored, stratified k-fold CV, SHAP feature importance, precision/recall
- Production: pipeline, dead-letter recovery, reproducibility, benchmark-validated
- Credibility: Nature Bioinformatics, co-authorship, benchmark

**Vocabulary to ban:** HIPAA, EHR, patient-facing, clinical decision support, compliance-grade (these belong in HealthTech)

**Bullet structure examples:**
```
Trained Random Forest on miRNA sequences at 95% (p<0.05) in R via stratified k-fold CV & F1 feature importance.
Analyzed scRNA-seq on scVI, scANVI, scGen, AmortizedLDA via W&B to reduce glioblastoma runtime 80→27 min.
Validated Nature Bioinformatics co-authorship benchmark via reproducibility-confirmed cross-architecture evaluation.
```

**Notes:**
- p<0.05 is appropriate here (academic audience expect it)
- Name the biology dataset/condition (glioblastoma, ISIC, Scripps miRNA) — specificity signals domain fluency
- Publication venue name adds credibility

---

## §D4 — CompBio Research

**Reader:** Academic PI, research committee, postdoc interviewer. Reads methodologically, evaluates statistical rigor, sample size, and reproducibility. Will read full bullet.

**Register:** Academic research register. Full methodology. Statistical detail. Lab/team scale context.

**Bullet length:** 28–45 words (2–3 lines acceptable and expected)

**Dominant verbs:** Trained, Developed, Validated, Engineered, Architected, Characterized, Quantified, Reduced

**Vocabulary to prefer:**
- Full statistical protocol: "stratified k-fold CV in R, with F1-scored feature importance... pathway enrichment analysis"
- p-values explicitly stated
- Sample sizes: "10,000+ Scripps miRNA samples", "70K ISIC/HAM10000 dermoscopic images"
- Research context: "within a 10-person lab", "across 30 concurrent engineering teams"
- Publication venues: "Nature Bioinformatics co-authorship", "Inspirit AI Research Program, 2023"
- Reproducibility protocols: "deterministic inference runs & cross-architecture evaluation protocols"

**Vocabulary to ban:** compliance-grade, HIPAA, actuarial (unless truly applicable)

**Bullet structure example:**
```
Trained Random Forest on miRNA sequences achieving 95% predictive accuracy (p<0.05) via stratified k-fold CV in R,
with F1-scored feature importance characterizing cancer-specific biomarker signatures through pathway enrichment analysis.

Reduced glioblastoma scRNA-seq pipeline runtime 80→27 min via systematic profiling across scVI, scANVI, scGen, & 
AmortizedLDA with W&B tracking, identifying optimal configurations for novel genomics datasets within a 10-person lab.
```

**Notes:**
- This is the only domain where 35–45 word bullets are acceptable
- Research team scale (10-person lab, 30 teams) contextualizes impact for academic readers
- Every metric needs its statistical validation context — not just "95%" but how it was validated
- Publications section required for this domain

---

## §D5 — DataScience

**Reader:** Data scientist / analytics engineering lead. Familiar with statistical methods, pipeline tooling, reproducibility. Values methodology explicitness + scale.

**Register:** Statistical, analytical, pipeline-focused. Bridges research rigor with production systems.

**Bullet length:** 18–28 words (1–2 lines)

**Dominant verbs:** Analyzed, Validated, Built, Trained, Automated, Reduced, Engineered, Integrated

**Vocabulary to prefer:**
- Stats: stratified CV, SHAP, F1, precision/recall, hypothesis testing, cross-cohort, reproducibility
- Pipelines: DuckDB, Redis, SQL, Kafka, ETL, sub-second latency
- Analytics: real-time, population records, feature importance, risk scoring, semantic search
- Data scale: 45M records, 70K images, 5,000+ tasks

**Vocabulary to ban:** compliance-grade, HIPAA (unless explicitly data governance context), clinical outcomes framing

**Bullet structure examples:**
```
Built DuckDB analytics engine with LLM NLP query interface achieving <1s latency on fleet readiness datasets for real-time analytics.
Trained Random Forest on 10,000+ Scripps miRNA samples at 95% (p<0.05) in R via k-fold CV & SHAP importance.
Analyzed predictive miRNA cancer signatures via SHAP feature importance for precision oncology hypothesis.
```

**Notes:**
- Statistical validation detail expected (stratified, k-fold, p-value) — more than SWE, less than CompBio_Research
- Latency/throughput metrics (sub-second, <1s) = production credibility
- "Analyzed" preferred over "trained" when evaluation > training is the point

---

## §D6 — FinTech

**Reader:** Quant firm / fintech engineering or quant research hiring manager. Values correctness guarantees, compliance, algorithm rigor, and reliability under load.

**Register:** Systems-engineering meets financial compliance. Formal correctness language. Risk-aware.

**Bullet length:** 18–26 words (1–2 lines)

**Dominant verbs:** Built, Implemented, Engineered, Eliminated, Achieved, Validated, Designed, Reduced

**Vocabulary to prefer:**
- Compliance: audit trail, auditability, validated delivery, zero data loss
- Reliability: dead-letter queue, retry backoff, validated throughput
- Algorithms: O(n log n), memoization, DP — algorithm complexity cited when relevant
- Finance-adjacent: actuarial queries, risk scoring, probabilistic methodology, risk-adjusted

**Vocabulary to ban:** clinical outcomes, HIPAA patient framing, glioblastoma, scRNA-seq context

**Bullet structure examples:**
```
Built Kafka+MongoDB pipeline with dead-letter queue recovery achieving zero data loss.
Implemented Rust production microservice for validated satellite scheduling algorithm across 5 components.
Validated 95%-accurate model for risk-adjusted probabilistic methodology via stratified CV & classifier comparison across 5 algorithms.
```

**Notes:**
- Algorithm complexity notation (O(n log n)) signals quant sensibility
- Audit trail / auditability language signals fintech/regulatory awareness
- Zero-data-loss framing (via dead-letter queue, retry backoff) is preferred over banned buzzwords (compliance-grade, idempotent)
- Avoid research-register language (no p<0.05 framing unless it's a validated method comparison)

---

## §D7 — HealthTech Industry

**Reader:** Digital health product/engineering manager. HIPAA-literate, EHR-aware, patient-outcome oriented. Industry product context, not research.

**Register:** Clinical-adjacent systems engineering. HIPAA, EHR, population health vocabulary. Production-grade framing.

**Bullet length:** 20–28 words (1–2 lines)

**Dominant verbs:** Built, Validated, Reduced, Engineered, Implemented, Achieved, Integrated, Automated

**Vocabulary to prefer:**
- Regulatory: HIPAA, EHR, HL7/FHIR, de-identification, audit trail, clinical governance
- Clinical: population health, clinical decision support, ICD-10, comorbidity, precision medicine
- Outcomes: clinical data pipeline, patient records, genomics pipeline
- Production: zero data loss, test coverage, deterministic reproducibility

**Vocabulary to ban:** p<0.05 academic framing, research team scale context, deep methodology chains (keep in HealthTech/CompBio_Research)

**Bullet structure examples:**
```
Built Kafka+MongoDB pipeline with at-least-once delivery achieving zero data loss for HIPAA clinical systems.
Validated comorbidity risk scoring via cross-cohort precision/recall across 45M population records for clinical decision support.
Built DuckDB analytics with LLM NLP interface for <1s HIPAA-compliant population health queries.
```

**Notes:**
- HIPAA modifier can frame any systems bullet as health-tech relevant
- "Clinical decision support" = key phrase for HealthTech industry employers
- Outcome framing: state what the system enables clinically, not just what was built
- Keep bullets production-focused — this is not an academic resume

---

## §D8 — HealthTech (Research / Academic Health)

**Reader:** Clinical researcher, biomedical PI, or academic medical center hiring committee. Reads full bullets, evaluates clinical validity of methodology.

**Register:** Clinical research register. Full methodology + clinical outcome. Similar depth to CompBio_Research but framed toward medicine, not molecular bio.

**Bullet length:** 28–45 words (2–3 lines expected)

**Dominant verbs:** Trained, Engineered, Validated, Built, Architected, Characterized

**Vocabulary to prefer:**
- Clinical: HIPAA-compliant, EHR-adjacent, clinical decision support, translational bioinformatics
- Research: reproducibility, co-authorship, deterministic evaluation, cross-architecture
- Methods: stratified CV, k-fold, F1, precision/recall, de-identified records, deterministic outputs
- Scale context: "UW-Madison Medical Center", "30 engineering teams", "interdisciplinary research team"

**Bullet structure example:**
```
Trained 6 Scikit-learn classifiers (Decision Tree, SVC, KNN, LogReg, K-Means, LDA) on OpenCV-preprocessed ISIC/HAM10000 
images, achieving 95% skin cancer accuracy via F1, precision/recall, & train/test split.

Engineered NLP pipeline for automated glioblastoma clinical literature synthesis via structured entity 
extraction & cross-paper validity scoring, cutting manual review time ~60% to accelerate drug discovery.
```

**Notes:**
- Named classifiers in parenthetical lists are expected here (academic = thoroughness signal)
- Clinical framing for every bullet: purpose is always patient outcome or research validity
- "Translational bioinformatics" and "precision medicine" are high-signal phrases
- Publications section valued — include if applicable

---

## §D9 — AIML HealthTech

**Reader:** Hybrid — ML engineer at health AI company, or clinical AI researcher. Wants both ML architectural depth AND clinical awareness.

**Register:** ML architecture + clinical application. Bridges §D2 (AIML Engineering) and §D7 (HealthTech Industry).

**Bullet length:** 20–28 words (1–2 lines)

**Dominant verbs:** Optimized, Validated, Built, Trained, Engineered, Designed, Integrated, Achieved

**Vocabulary to prefer:**
- ML: PyTorch, W&B, scVI/scANVI, NLP, entity extraction, convergence, architectures
- Clinical: clinical genomics, EHR, HIPAA-adjacent, ICD-10, population health, de-identification
- Methodology: deterministic reproducibility, stratified evaluation, cross-architecture

**Bullet structure examples:**
```
Validated convergence across all 4 architectures via W&B for UW-Madison clinical genomics pipeline reproducibility.
Built Kafka+MongoDB pipeline with at-least-once delivery & zero data loss for HIPAA-adjacent clinical systems.
Designed hybrid Groq Llama / Python ICD-10 scoring architecture for reproducible & auditable clinical outputs.
```

**Notes:**
- ML technique named → clinical purpose stated. Every bullet has both halves.
- "HIPAA-adjacent" instead of "HIPAA" where it's not literally HIPAA-governed — more accurate
- W&B experiment tracking framing signals reproducibility discipline valued in clinical AI

---

## §D10 — General (Broad Audience)

**Reader:** Non-domain-specific recruiter, or employer evaluating breadth. Scans for biggest impact numbers first.

**Register:** Broad professional. Lead with the largest metric in each bullet. Mix of technical and outcome language. No domain jargon.

**Bullet length:** 15–28 words (1–2 lines)

**Dominant verbs:** Engineered, Built, Architected, Eliminated, Reduced, Directed, Delivered

**Notes:**
- Every bullet should land on the biggest metric as early as possible
- Avoid domain jargon (no glioblastoma, no HIPAA, no compliance-grade) unless immediately explained
- The General resume is the "skim-first" resume — bold numbers carry the load
- OK to have somewhat longer bullets if they compress multiple signals (system + metric + outcome)

---

## §D11 — Infrastructure / Distributed Systems

**Reader:** Infrastructure, platform, or SRE hiring manager. Scans for scale numbers, failure handling, and which systems you actually operated. Spends <3 seconds per bullet.

**Register:** Terse, operational. Name the component and the guarantee it provides. No clinical, research, or product-marketing language.

**Bullet length:** 12–18 words (1 line)

> External convention for this domain is 15–25 words across 1–2 lines ([BeamJobs](https://www.beamjobs.com/resumes/full-stack-developer-resume-examples), [Zety](https://zety.com/blog/full-stack-developer-resume-example)). This repo cannot reach the top of that range on one line: the `eff ≤ 116` cap in `audit_resumes.js` (real wrap point ≈110 chars) combined with bold markup tops out near 18 words. Measured corpus average is 13.4–13.7 words across every domain. **12–18 is the achievable band — do not pad toward 25.**

**Dominant verbs:** Built, Engineered, Designed, Implemented, Validated, Achieved, Eliminated, Reduced, Optimized

**Vocabulary to prefer:**
- Guarantees: at-least-once delivery, dead-letter recovery, idempotent, fault-tolerant, backward compatible
- Scale: N events/sec, N components, N+ records, N nodes / N edges
- Systems: event bus, service mesh, object storage, consumer endpoint, query layer, retention window

**Vocabulary to ban:** clinical, HIPAA, p<0.05, genomics, glioblastoma, mission-critical, at scale, compliance-grade, robust, scalable

**Bullet structure examples:**
```
Validated TAK-media distributed pipeline across 5 components: MongoDB, AWS S3, CDN, Istio & Kafka.
Built fault-tolerant Kafka+MongoDB pipeline at thousands events/sec with dead-letter queue recovery.
Designed cot-ds REST API /markers query layer with 5 filter dimensions at full backward compatibility.
```

**Notes:**
- Name the specific components. "5 components: MongoDB, AWS S3, CDN, Istio & Kafka" outscores "distributed system" on both ATS and human read
- State the guarantee, not the effort. Delivery semantics and recovery paths are this domain's currency
- `pytest` is **never** usable, in any domain or section — banned corpus-wide, no exemption. Write `Integration Testing` / `Unit Testing` in TECHNOLOGIES and name the delivery mechanism (`Docker`, `Kubernetes`, `GitHub Actions`, CI/CD) in the bullet instead.
- `fault-tolerant`, `idempotent`, `high-throughput`, `zero data loss`, `provider-agnostic` are exempted from `BANNED` for this domain only (`generate_latex.js` → `BANNED_EXEMPTIONS`). Use each **at most once** per resume — repetition triggers ATS density penalties, see BULLET_FORMAT_SPEC §12.5
- `mission-critical` and `at scale` stay banned here. They are vague intensifiers, not technical properties
- Coursework: systems-focused (Big Data & Distributed Systems, Operating Systems, Advanced Algorithms, Cryptography)

---

## §D12 — FullStack (Product / Full-Stack Engineering)

**Reader:** Product engineering manager at a company shipping user-facing software. Scans for the framework, the surface shipped, and whether you own both ends.

**Register:** Product-focused and concrete. Name the framework and what a user can actually do. No defense, clinical, or research framing.

**Bullet length:** 12–18 words (1 line)

> External convention for this domain is 15–25 words across 1–2 lines ([BeamJobs](https://www.beamjobs.com/resumes/full-stack-developer-resume-examples), [Zety](https://zety.com/blog/full-stack-developer-resume-example)). This repo cannot reach the top of that range on one line: the `eff ≤ 116` cap in `audit_resumes.js` (real wrap point ≈110 chars) combined with bold markup tops out near 18 words. Measured corpus average is 13.4–13.7 words across every domain. **12–18 is the achievable band — do not pad toward 25.**

**Dominant verbs:** Built, Designed, Implemented, Deployed, Integrated, Achieved, Reduced

**Vocabulary to prefer:**
- Frontend: component, responsive layout, App Router, animation, typography hierarchy
- Contract: REST API, GraphQL, session state, stateless routing, backward compatible
- Delivery: deployed, automated CI/CD, latency, per-session, end-to-end

**Vocabulary to ban:** clinical, HIPAA, p<0.05, genomics, tactical, mission-critical, at scale, compliance-grade

**Bullet structure examples:**
```
Built Next.js 14 App Router portfolio in React.js, TypeScript & Tailwind CSS across 6 sections.
Built full-stack SAT prep app in React.js, TypeScript & FastAPI with GPT-4o question generation.
Designed 3-layer backend isolating LLM integration, stateless REST API & session state across 3 sections.
```

**Notes:**
- Show both ends in one bullet where it is true — "React.js fleet-readiness UI over DuckDB+Redis" reads as full-stack ownership in a way two separate bullets do not
- Lead with the user-visible surface, then the internals. A backend detail with no surface attached belongs on the Infrastructure resume instead
- **Frontend depth is this domain's genuine gap.** The vault has no production frontend built at team scale — every frontend artifact is solo or a class project. Do not inflate scope or invent users. See §14
- Coursework: Web Development and Game Development alongside core CS

---

## Cross-Domain Bullet Length Reference

| Domain | Target Words | Max Lines | Register |
|---|---|---|---|
| SWE_General | 12–22 | 1–2 | Terse, systems |
| AIML_Engineering | 18–28 | 1–2 | Technical, architecture |
| CompBio_Industry | 18–26 | 1–2 | Bio + stats + production |
| CompBio_Research | 28–45 | 2–3 | Full methodology, academic |
| DataScience | 18–28 | 1–2 | Statistical + pipeline |
| FinTech | 18–26 | 1–2 | Compliance + reliability |
| HealthTech_Industry | 20–28 | 1–2 | HIPAA + clinical outcomes |
| HealthTech | 28–45 | 2–3 | Clinical research, academic |
| AIML_HealthTech | 20–28 | 1–2 | ML + clinical hybrid |
| General | 15–28 | 1–2 | Broad, metric-lead |
| Infrastructure | 12–18 | 1 | Terse, operational |
| FullStack | 12–18 | 1 | Product, framework-led |

---

## Cross-Domain Vocabulary Quick Reference

| Term / Phrase | SWE | AIML_Eng | CompBio_Ind | CompBio_Res | DS | FinTech | HT_Ind | HT | AIML_HT | Gen | Infra | FS |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| HIPAA | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | ✓ | ✓ | ✓ | ✗ | ✗ | ✗ |
| p<0.05 | ✗ | ✓ | ✓ | ✓ | ✓ | ✗ | ✗ | ✓ | ✗ | ✗ | ✗ | ✗ |
| compliance-grade | ✗ | ✗ | ✗ | ✗ | ✗ | ✓ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ |
| glioblastoma / miRNA | ✗ | ✗ | ✓ | ✓ | ✓ | ✗ | ✓ | ✓ | ✓ | ✗ | ✗ | ✗ |
| scRNA-seq | ✗ | ✓ | ✓ | ✓ | ✓ | ✗ | ✓ | ✓ | ✓ | ✗ | ✗ | ✗ |
| clinical decision support | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | ✓ | ✓ | ✓ | ✗ | ✗ | ✗ |
| algorithm complexity O(n) | ✗ | ✗ | ✗ | ✗ | ✗ | ✓ | ✗ | ✗ | ✗ | ✗ | ✓ | ✗ |
| W&B / experiment tracking | ✗ | ✓ | ✓ | ✓ | ✓ | ✗ | ✓ | ✓ | ✓ | ✗ | ✗ | ✗ |
| ACID-compliant | ✗ | ✗ | ✗ | ✗ | ✗ | ✓ | ✗ | ✓ | ✗ | ✗ | ✓ | ✗ |
| publication venue name | ✗ | ✗ | ✓ | ✓ | ✗ | ✗ | ✗ | ✓ | ✗ | ✗ | ✗ | ✗ |
| team scale context | ✗ | ✗ | ✗ | ✓ | ✗ | ✗ | ✗ | ✓ | ✗ | ✗ | ✗ | ✗ |
| fault-tolerant / idempotent | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | ✓ | ✗ |
| named component list | ✓ | ✗ | ✗ | ✗ | ✗ | ✓ | ✗ | ✗ | ✗ | ✗ | ✓ | ✗ |
| framework name (Next.js/React) | ✓ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | ✓ | ✗ | ✓ |
| user-facing surface | ✓ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | ✓ | ✗ | ✓ |
| full methodology chain | ✗ | ✗ | ✗ | ✓ | ✗ | ✗ | ✗ | ✓ | ✗ | ✗ | ✗ | ✗ |

---

## Common Anti-Patterns (all domains)

- **Domain bleed:** Using HIPAA in SWE bullets, or glioblastoma in FinTech bullets
- **Hollow verbs:** "worked on", "helped with", "contributed to" — banned
- **Tech without purpose:** "Used Docker" with no delivery or outcome
- **Metric without method:** "95% accuracy" with no classifier or evaluation method named
- **Research length in SWE:** 35-word methodological chains in a SWE bullet
- **Terse bullets in research:** 12-word bullets in CompBio_Research signal shallow work to an academic reader

