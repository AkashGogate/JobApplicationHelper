# Domain Resume Research & Bullet Anatomy

> Source-backed rules for what makes a strong bullet in each resume domain.  
> This is a living reference — update when new examples or counter-examples found.  
> Companion to: `DOMAIN_LANGUAGE_SPEC.md` (vocab/length rules), `BULLET_FORMAT_SPEC.md` (format constraints)

---

## How to Read This Doc

Each domain section has three parts:
1. **Bullet anatomy** — the actual formula, emphasis order, and what each slot must contain
2. **What distinguishes this domain** — what makes bullets here different from generic SWE bullets
3. **Source examples** — real bullets from industry sources, annotated

Industry standard confirmed = at least 2 independent sources agree.

---

## SWE_General / General

### Bullet Anatomy
```
[Strong action verb] + [specific tech/system changed] + [metric]
```
Emphasis order: **system change first, metric last.**  
The tech detail IS the main clause, not a parenthetical.

### Formula breakdown
- **Verb**: Built, Reduced, Optimized, Led, Shipped, Automated, Designed — past tense, ownership-level
- **System**: the specific component changed (not "the backend" — "the Java Spring Boot endpoint on the auth service")
- **Metric**: latency (ms/%), scale (users/requests), reliability (uptime/crash rate), delivery speed, test coverage %

### What distinguishes SWE bullets
- **Ownership signal**: reader should feel one person caused the change, not a team
- **System specificity**: named component + named tech, not category ("database" → "MySQL schema", "API" → "Redis-cached REST endpoint")
- **Outcome is deployment-grade**: not "model trained" but "shipped to 1.8M users"
- **No methodology sprawl**: one system change, one metric — not "using X with Y across Z"
- **Forbidden**: vague verbs (helped, assisted, worked on), unquantified claims, compound chains

### Source examples (annotated)
```
"Reduced API latency 42% by rewriting Java Spring Boot endpoints + Redis caching for 1.8M monthly requests"
→ Verb: Reduced | System: Spring Boot endpoints | How: Redis | Metric: 42%, 1.8M scale ✓

"Led migration to Kubernetes, cutting deployment errors 88%"
→ Verb: Led | System: Kubernetes migration | Metric: 88% errors ✓

"Optimized Redis caching to reduce API latency 71%"
→ Verb: Optimized | System: Redis caching | Metric: 71% latency ✓

"Rebuilt React checkout flows, lifting mobile conversion 14% and cutting load time 3.9s→2.1s"
→ Verb: Rebuilt | System: React checkout | Metric: 14% conversion + load time ✓

"Cut Android crash rate 37% by fixing memory leaks, adding test coverage, improving offline sync"
→ Verb: Cut | System: Android app | How: 3 concrete fixes | Metric: 37% crash rate ✓
```

### Rules derived (additions to BULLET_FORMAT_SPEC §14)
- Metric type must be deployment-grade: latency, throughput, scale, coverage, reliability — NOT "improved efficiency"
- System must be named at component level, not service/app level
- Never chain "via X with Y across Z" — one technical mechanism per bullet
- Verb must imply sole or primary ownership (not "collaborated on" or "supported")

### Sources
- https://www.beamjobs.com/resumes/software-engineer-intern-resume-examples
- https://www.beamjobs.com/resumes/software-engineer-resume-examples
- https://blog.careerscribeai.com/software-engineer-resume-bullets-2/
- https://resumeworded.com/software-engineer-intern-resume-example

---

## AIML_Engineering

### Bullet Anatomy
```
[Action verb] + [model/framework + what it does] + [dataset/scale] + [improvement metric]
```
Emphasis order: **model/framework first, scale second, improvement metric last.**

### Formula breakdown
- **Verb**: Trained, Optimized, Deployed, Architected, Built, Fine-tuned, Benchmarked
- **Model context**: named framework (PyTorch, TensorFlow) + task (classification, NLP, recommendation)
- **Scale**: dataset size (10K images, 1M tokens), number of architectures compared, benchmark task count
- **Metric**: accuracy %, latency/runtime change, benchmark score delta (e.g. 15pp over baseline)

### What distinguishes ML bullets
- **Model metric pairs with business outcome**: "96% fraud-detection precision → prevented $3.2M losses" — the ML metric alone is not enough
- **Training specifics matter**: architecture choice, training strategy (k-fold, stratified split), or hardware optimization named explicitly
- **Benchmark comparison**: if comparing models, name the baseline (ReAct, random forest, etc.)
- **ATS-critical**: tools named inline — PyTorch, TensorFlow, MLflow, W&B, Hugging Face — not in a skills section alone

### Source examples (annotated)
```
"Developed neural networks using TensorFlow + PyTorch, improving image classification accuracy 20%"
→ Verb: Developed | Framework: TF + PyTorch | Task: image classification | Metric: 20% ✓

"Implemented random forests + gradient boosting to predict customer churn with 85% accuracy"
→ Verb: Implemented | Algorithms named | Outcome: churn prediction | Metric: 85% ✓

"Built deep learning model using Keras/TensorFlow to classify skin lesions, achieving 90% on 10K+ images"
→ Verb: Built | Framework + task | Scale: 10K+ | Metric: 90% accuracy ✓

"Led 3-intern team to deploy ML pipeline automating preprocessing + training, improving efficiency 50%"
→ Leadership + deployment + metric; note pipeline framing, not just model framing ✓

"Built recommendation system using Apache Spark + MLlib, increasing user engagement 25%"
→ Infrastructure-level ML + business metric ✓
```

### Rules derived
- Always pair model accuracy metric with a downstream impact (business, scale, or benchmark comparison)
- Name training strategy when it affects validity: stratified split, k-fold CV, W&B tracking
- For architecture comparisons: "across 4 architectures" not "multiple models"
- Don't list multiple frameworks without linking each to a different outcome

### Sources
- https://resumeworded.com/machine-learning-intern-resume-example
- https://www.beamjobs.com/resumes/machine-learning-resume-examples
- https://resumeoptimizerpro.com/blog/machine-learning-engineer-resume-examples

---

## DataScience

### Bullet Anatomy
```
[Action verb] + [method/algorithm] + [dataset context] + [business metric]
```
Emphasis order: **business outcome is the headline, method is how you got there.**

### Formula breakdown
- **Verb**: Analyzed, Built, Generated, Modeled, Predicted, Validated, Deployed
- **Method transparency**: name the algorithm (XGBoost, clustering, predictive modeling) — DataScience bullets uniquely show their work
- **Dataset context**: row count, user count, time range — anchors credibility
- **Business metric**: revenue impact, churn reduction %, engagement lift, cost savings — must be dollar or % not just model accuracy

### What distinguishes DataScience bullets
- **Business outcome leads**: Unlike ML Engineering (accuracy-first), DataScience bullets lead with what changed for the business
- **Algorithm named but subordinate**: "using XGBoost" appears mid-bullet, not as the lead
- **Cross-functional framing**: DataScience often names the team/stakeholder ("liaised with marketing", "guided product strategy") because DS is inherently a service function
- **Scale is dataset scale**, not system scale: "100M rows", "25K monthly active users" — not "1.8M requests/sec"
- **Double-metric OK**: "churn -40%, retention +25%" where both follow from same analysis

### Source examples (annotated)
```
"Built customer churn prediction model using Python + XGBoost on 120K+ records, improving retention accuracy 18% and reducing churn 4%"
→ Verb: Built | Method: XGBoost | Scale: 120K records | Metric: 18% accuracy + 4% churn reduction ✓

"Analyzed 25K monthly active users via clustering; outputs guided product strategy → 2x engagement, -30% drop-off"
→ Verb: Analyzed | Scale: 25K | Method: clustering | Metric: dual business outcomes ✓

"Generated insights on churn + renewal from 100M-row SQL tables"
→ Scale dominant (100M rows is the credibility signal) | Business framing ✓

"Liaised with marketing on email/social campaigns using predictive modeling → 35% revenue increase"
→ Cross-functional framing + method + business outcome ✓
```

### Rules derived
- **Business metric is mandatory** — model accuracy alone is not a DataScience bullet outcome
- Name the algorithm but keep it mid-clause, not leading
- Cross-functional context (who used the output) strengthens DataScience bullets specifically
- "Dataset of X rows" is a valid and expected credibility anchor — use it

### Sources
- https://resumeworded.com/data-scientist-resume-examples
- https://www.beamjobs.com/resumes/data-science-resume-example-guide
- https://resumegenius.com/resume-examples/data-scientist-resume-example

---

## FinTech

### Bullet Anatomy
```
[Action verb] + [system/infra component] + [specific mechanism] + [financial or performance metric]
```
Emphasis order: **system change first, then mechanism, then financial-grade metric.**

### Formula breakdown
- **Verb**: Built, Reduced, Cut, Architected, Processed, Deployed, Optimized
- **System**: financial-domain system (payment gateway, transaction pipeline, risk engine, scheduling system)
- **Mechanism**: the specific optimization (replacing ORM with raw SQL, adding Redis, p99 vs average distinction)
- **Metric**: p99 latency (ms), transaction volume ($B/yr), throughput (events/sec), cost savings ($), error rate

### What distinguishes FinTech bullets
- **p99 latency, not average**: FinTech uses tail latency metrics (p99, p95) because SLAs are tail-based
- **Financial scale signals seniority**: "$2.8B annual volume", "$500K annually" — dollar amounts contextualize the stakes
- **Compliance implicit**: HIPAA for health, but FinTech implies accuracy and reliability requirements without stating them (don't add "compliance-grade" as a modifier)
- **SWE bullets apply** but with financial domain vocabulary and tighter latency specificity
- **Correctness over throughput**: FinTech prioritizes correctness (error rates, crash rates) not just speed

### Source examples (annotated)
```
"Cut checkout API p99 latency 840ms→210ms by replacing ORM hot path with raw SQL"
→ Verb: Cut | System: checkout API | Mechanism: ORM→raw SQL | Metric: specific ms delta ✓

"Reduced infrastructure costs 25% ($500K annually) at Series C fintech"
→ Verb: Reduced | System: infra | Metric: % + absolute dollar ✓

"Architected real-time transaction system processing $2.8B annual volume"
→ Verb: Architected | Scale: $2.8B | No mechanism needed when scale is the point ✓

"Automated GitHub Actions CI/CD pipeline, reducing deploy time from 45min to 8min"
→ Same SWE formula applies; FinTech just adds financial-domain context ✓
```

### Rules derived
- Use p99 (not "average") when citing latency — signals FinTech-specific rigor
- Pair % metric with absolute dollar where possible ("25%, $500K saved")
- Don't write "compliance-grade" or "ACID-compliant" — compliance is table stakes, not a differentiator
- Financial domain vocabulary: settlement, reconciliation, transaction, throughput, SLA, hedge, risk score

### Sources
- https://blog.careerscribeai.com/software-engineer-resume-bullets-2/
- https://www.livecareer.com/resume-examples/all/fintech
- https://resumeworded.com/software-engineer-resume-examples

---

## CompBio_Research

### Bullet Anatomy
```
[Action verb] + [biological system + tool] + [dataset scale] + [scientific outcome]
```
Emphasis order: **biological problem + method first, scientific contribution last.**  
This domain is the only one where **method IS the story** — methodology before outcome.

### Formula breakdown
- **Verb**: Analyzed, Developed, Validated, Trained, Designed, Built, Reduced
- **Biological system**: named disease/cell type + sequencing method (glioblastoma scRNA-seq, RNA-seq from cancer cell lines)
- **Tool**: named bioinformatics tool (scVI, Bioconductor, DESeq2, Scanpy) — industry expects these named
- **Dataset scale**: cell count, sample count, paper count — research credibility anchor
- **Scientific outcome**: publication track, reproducibility confirmed, processing time cut, accuracy achieved

### What distinguishes CompBio_Research bullets
- **Method IS content**: In SWE you hide complexity behind a metric. In CompBio you show the method because the method is the scientific contribution.
- **Biological context is not jargon**: "glioblastoma scRNA-seq" is not buzzword sprawl — it's specificity that signals domain expertise to a research PI
- **Publication-track framing**: "for Nature Bioinformatics co-authorship" is a legitimate and expected outcome statement in research resumes
- **Dataset scale = credibility**: "10,000+ Scripps samples", "200+ cancer cell lines" — scale signals research rigor
- **Outcome is scientific, not business**: accuracy, reproducibility, processing efficiency — not revenue or user engagement
- **Still concise**: research bullets at 12-18 words — longer than SWE only when biological context requires naming disease + tool + dataset

### Source examples (annotated)
```
"Analyzed RNA-seq from 200+ cancer cell lines using R + Bioconductor; developed Python pipeline reducing processing 3 days→4 hours"
→ Method (RNA-seq + tool) | Scale (200+ lines) | Outcome (time cut) ✓

"Developed novel algorithm for genomic sequence alignment, increasing accuracy 25% and reducing compute time 40%"
→ Method (algorithm) | Outcome (accuracy + speed) ✓

"Led development of research project exploring drug treatments by analyzing 300+ datasets"
→ Scale dominant | Research framing ✓

"Developed 5 new computational algorithms for long-range sequencing of tumors"
→ Output metric (5 algorithms) + domain specificity ✓
```

### Rules derived
- **Naming the disease + sequencing method is required** in research bullets — this is domain vocabulary, not jargon
- Publication-track language ("for Nature Bioinformatics co-authorship") is appropriate and expected
- Biological context is NOT compound-chain buzzword sprawl — "glioblastoma scRNA-seq pipeline via PyTorch across 4 architectures" is fine; "leveraging robust scalable seamless ML inference" is not
- Still apply: no redundant modifiers, no hollow buzzwords (robust, seamless, scalable, novel where unearned)
- Processing time improvement (3 days → 4 hours) is a strong CompBio metric — use it
- Methods section: tool names (scVI, Scanpy, DESeq2) are required for ATS in biology roles

### Sources
- https://resumegenius.com/resume-examples/bioinformatics-resume
- https://resumehead.com/blog/bioinformatics-resume-example
- https://www.velvetjobs.com/resume/computational-biology-resume-sample
- https://www.resumonk.com/resume-examples/bioinformatics-resume

---

## CompBio_Industry

### Bullet Anatomy
```
[Action verb] + [pipeline/tool + biological application] + [throughput/adoption metric]
```
Emphasis order: **production usability first, biological specificity second.**  
CompBio_Industry is CompBio_Research shifted toward pipeline engineering.

### What distinguishes CompBio_Industry from CompBio_Research
- **Audience is engineering teams, not PIs**: emphasize tool adoption, throughput, team usability — not publication
- **Pipeline reliability matters**: dead-letter recovery, fault tolerance (the engineering concerns valid in industry biology)
- **Speed/throughput is primary metric**: "processing speed 35% faster", "tool adopted by 4 teams" — not publication track
- **Cross-functional framing**: "lab scientists can use this tool" is a valid outcome; research resumes don't frame it that way
- **Biological domain still named**: you still say "scRNA-seq", "genomics", "NGS" — just the outcome shifts

### Rules derived
- Drop publication-track language, keep biological domain specificity
- Frame tools by adoptability: "Developed computational biology tools usable by lab scientists" vs "Developed algorithm for genomics literature"
- Throughput and scale metrics preferred over accuracy-only metrics
- Team/user adoption is a valid and expected outcome metric in industry bio roles

### Sources
- https://www.velvetjobs.com/resume/computational-biology-resume-sample
- https://www.qwikresume.com/resume-samples/computational-biologist/
- https://resumehead.com/blog/bioinformatics-resume-example

---

## HealthTech / HealthTech_Industry

### Bullet Anatomy
```
[Action verb] + [clinical AI application] + [compliance/EHR context] + [clinical outcome metric]
```
Emphasis order: **clinical application + regulatory context + outcome — three parts, all required.**

### Formula breakdown
- **Verb**: Built, Deployed, Integrated, Developed, Implemented
- **Clinical application**: named clinical task (sepsis prediction, ICD-10 risk scoring, radiology AI, clinical decision support)
- **Compliance context**: HIPAA, EHR platform (Epic, Cerner), HL7/FHIR, de-identification — not optional, not as a modifier but as a concrete detail
- **Clinical outcome**: mortality reduction, diagnostic accuracy, radiologist time saved, false-positive rate — patient-impact metrics

### What distinguishes HealthTech bullets
- **Three-part requirement is industry standard**: AI application + compliance context + clinical outcome — missing any one weakens the bullet significantly
- **EHR platform specificity**: "Epic EHR", "Cerner", "HL7/FHIR" signals domain competency — generic "EHR integration" is weaker
- **Clinical metrics > engineering metrics**: "reducing ICU mortality 15%" beats "reducing latency 40ms" as a HealthTech outcome
- **Regulatory literacy signals trust**: mentioning HIPAA, FDA clearance, or audit trail is a differentiated signal in health roles
- **Still SWE-structured**: not academic — HealthTech_Industry uses same clean action+metric format as SWE, just clinical vocabulary

### Source examples (annotated)
```
"Developed Clinical Decision Support system using PyTorch + Epic EHR integration, achieving 92% accuracy in sepsis prediction, reducing ICU mortality 15%"
→ Application (CDS) | EHR context (Epic) | Clinical metric (mortality) ✓

"Built Medical Imaging AI pipeline using MONAI + DICOM, reducing radiologist reading time 30% while maintaining 95% sensitivity for lung nodules"
→ Application (radiology AI) | Tech (MONAI + DICOM) | Dual metrics (time + accuracy) ✓

"Deployed Clinical AI models in Epic EHR with HIPAA compliance"
→ Deployment context (Epic + HIPAA) | Compliance as concrete fact, not modifier ✓

"Built Medical Imaging AI pipeline achieving FDA 510(k) clearance"
→ Regulatory outcome is the metric ✓
```

### Rules derived
- HIPAA, EHR platform, and clinical outcome are **all three required** — not decorative modifiers
- "HIPAA-compliant" as a standalone modifier is weak; name the EHR system and the audit mechanism
- Clinical outcome metric is more powerful than engineering metric for HealthTech hiring panels
- "Reproducible & auditable" (without clinical context) is hollow — replace with what specifically was auditable and why
- HealthTech_Industry follows SWE bullet structure (not research structure) — no methodology sprawl

### Sources
- https://www.resumeadapter.com/blog/ai-healthcare-specialist-resume-keywords
- https://resume.io/resume-examples/ai-engineer
- https://cvcompiler.com/ai-engineer-resume-examples

---

## AIML_HealthTech

### Bullet Anatomy
```
[Action verb] + [ML system] + [clinical data context] + [clinical or model metric]
```
Hybrid: ML Engineering bullet structure + HealthTech clinical outcome framing.

### What distinguishes AIML_HealthTech
- **ML depth required**: architecture, training strategy, W&B tracking — same as AIML_Engineering
- **Clinical grounding required**: patient records scale, ICD-10/EHR context, HIPAA scope — same as HealthTech
- **Dual audience**: ML engineers want to see training rigor; clinical stakeholders want to see patient outcomes
- **Two-metric pattern**: model metric (accuracy, runtime) paired with clinical metric (records processed, clinical outcome) — both in same bullet

### Source examples (annotated)
```
"Developed Keras/TensorFlow model classifying skin lesions benign/malignant, 90% accuracy on 10K+ images"
→ ML rigor (framework + architecture) + clinical task (skin lesion classification) + scale ✓

"Integrated Deepgram streaming transcription for real-time voice-to-ICD-10 risk scoring over 45M population health records"
→ ML system (Deepgram) + clinical application (ICD-10) + scale (45M records) ✓

"Built clinical risk engine on 1,080-node ICD-10 graph, 92% accuracy in sepsis prediction"
→ Clinical AI application + scale (1,080 nodes) + model metric ✓
```

### Rules derived
- Both ML metric (accuracy, runtime) and clinical metric (records, patient outcomes) required — one alone is insufficient
- Name the training strategy: W&B tracking, stratified split, k-fold CV
- Scale in patient records ("45M population health records") is the clinical credibility anchor — don't drop it
- Follow HealthTech rule: HIPAA/EHR context required when the data is patient data

### Sources
- https://www.resumeadapter.com/blog/ai-healthcare-specialist-resume-keywords
- https://resumeworded.com/machine-learning-intern-resume-example
- https://cvcompiler.com/ai-engineer-resume-examples

---

## Cross-Domain Rules (apply everywhere)

Confirmed across all 7 source clusters:

1. **Action verb first, always** — past tense, ownership-level (Built, Reduced, Led, Optimized, Deployed)
2. **One bullet = one outcome** — no compound chains via X with Y across Z
3. **Quantify every bullet** — %, ms, $, user count, dataset rows, accuracy, time delta
4. **Name specific tools** — not "ML framework" but "PyTorch"; not "database" but "Redis + DuckDB"
5. **No buzzwords** — robust, seamless, scalable, leveraged, enterprise-grade, mission-critical: all blocked
6. **Bullet length**: 15-25 words is universal; research domains (CompBio, HealthTech research) may extend to 30 when methodological context requires it — but never padding

### What separates domains is **emphasis order**:
| Domain | Lead with | Close with |
|--------|-----------|------------|
| SWE | System changed | Deployment metric |
| AIML | Model + framework | Accuracy or benchmark delta |
| DataScience | Business outcome | Method (mid-clause) |
| FinTech | System + p99 metric | Dollar or % financial impact |
| CompBio Research | Biological problem + tool | Scientific outcome |
| CompBio Industry | Pipeline throughput | Team adoptability |
| HealthTech | Clinical application + EHR | Patient-impact metric |
| AIML_HealthTech | ML system | Clinical scale metric |

---

*Last updated: 2026-08-10. Sources fetched and verified this session.*
