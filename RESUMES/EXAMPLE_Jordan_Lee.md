# Jordan Lee — Resume (EXAMPLE / TEMPLATE)
> **This is a fictional, fully made-up example.** "Jordan Lee," the university, employers, and every number below are invented to demonstrate this repo's resume format and bullet style — none of it is real data. Copy this file's structure, replace every section with your own real, truthful experience, and run it through `generate_latex.js` the same way the rest of this pipeline does.
> **Focus:** backend/full-stack software engineering (swap this line for your own domain focus)

555-010-0100 ● jordan.lee@example.com ● jlee@example.edu ● linkedin.com/in/jordan-lee-example ● github.com/jordanlee-example

---

## EDUCATION
**Example State University** — Graduating May 2027
Bachelor of Science in Computer Science | Dean's List Fall 2025, Spring 2026 | 3.7 GPA
Coursework: Data Structures, Algorithms, Operating Systems, Databases, Computer Networks

## TECHNOLOGIES
**Languages:** Python, Java, TypeScript, SQL, Bash
**Systems & Tools:** React, Node.js, PostgreSQL, Docker, AWS, Git, GitHub Actions

## EXPERIENCE

### Northwind Analytics | Software Engineer Intern | May 2026 – Aug 2026
- Built a **PostgreSQL**-backed billing-reconciliation service processing **3** upstream data feeds at **10,000+** records/day with zero manual intervention.
- Reduced average report-generation latency **12s→2s** by replacing a synchronous export job with a queued, batched **Node.js** worker.
- Wrote **40+** integration tests across the reconciliation service using **Docker Compose**-based CI, catching **3** pre-release data-mismatch bugs.
- Extended an internal REST API with 4 new filter parameters while preserving backward compatibility for **2** existing client teams.

### Example State University Computing Help Desk | Student Technician | Sep 2025 – Present
- Resolved **150+** student hardware/software tickets per semester, maintaining a **95%** same-day resolution rate.
- Built a **Python** ticket-triage script auto-tagging incoming requests by category, cutting manual sorting time **~40%**.

## TECHNICAL PROJECTS

**Study Group Matcher** (github.com/jordanlee-example/study-group-matcher) — Jan 2026 – Mar 2026
- Built a full-stack **React** + **FastAPI** app matching students into study groups by shared course schedule and availability overlap.
- Designed a **PostgreSQL** schema supporting **500+** simulated students across **30** courses without duplicate-group assignment.

**Campus Event Finder** (github.com/jordanlee-example/campus-events) — Jun 2025
- Developed a **TypeScript** + **Node.js** API aggregating campus event listings from **3** sources into one searchable feed.
- Deployed via **GitHub Actions** CI/CD to a free-tier host, serving a working demo for a class project.

## LEADERSHIP

### Example State Hackathon Club | Event Co-Organizer | Sep 2025 – Present
- Co-organized a **120-participant** campus hackathon, coordinating **8** sponsor workshops and judging logistics.

### Intramural Soccer | Team Captain | Aug 2024 – Present
- Captained a **12-person** intramural team for **3** consecutive seasons, organizing practices and lineup planning.

---
> **How to use this template:** replace every bullet with your own real, verifiable experience (see `RESUMES/BULLET_FORMAT_SPEC.md` for the bullet-writing rules this repo enforces, and `RESUMES/DOMAIN_LANGUAGE_SPEC.md` for domain-specific vocabulary/register). Then compile it the same way any other resume in this repo is compiled:
> ```bash
> node RESUMES/generate_latex.js --md RESUMES/EXAMPLE_Jordan_Lee.md
> ```
