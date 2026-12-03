# JD Resume Generation — Approach A Reference

## What It Does

Generates a JD-tailored resume markdown in 4 steps, two programmatic and two Claude calls:

1. **Parse vault** (0 tokens) — reads `Gogate_Akash_Master_Vault.md` using the same parser as `vault_assembler.js`. Extracts all entries (`section`, `header`, `bullets[]`, `vaultNote`) plus the raw `TECHNOLOGIES` and `EDUCATION` sections.

2. **Score entries by JD keywords** (0 tokens) — tokenizes the JD text, removes stopwords, scores each vault entry by word overlap against header + bullets + vaultNote. Selects top 4 EXPERIENCE, 4 TECHNICAL PROJECTS, 2 LEADERSHIP entries.

3. **Claude call 1: condense bullets** (~1,500–2,000 tokens input) — sends selected entries + JD to Claude. Claude picks 3-4 most JD-relevant bullets per entry and condenses each to ≤20 words following the same hard format rules as the domain MD pipeline: action verb → bolded metric → JD-relevant Z keywords.

4. **Claude call 2: format resume** (~2,500–3,000 tokens input) — sends condensed bullets (with entry headers preserved) + JD-filtered TECHNOLOGIES + raw EDUCATION to Claude. Claude formats the full resume MD, selects relevant tech rows, picks degree framing (CS only vs CS+Biology), and selects 6-8 JD-relevant courses.

## Why Not Vault Dump

Domain MDs were built via `vault_assembler.js` — programmatic filtering + Claude condensation from pre-selected entries + human review. Dumping the full vault (~19K tokens) asks Claude to select + condense + format all at once without the `[VAULT NOTE]` track-framing annotations that guide selection. Output quality degrades. Approach A replicates the vault_assembler pipeline but swaps domain-track filtering for JD keyword scoring.

## Token Economics

| Phase | Tokens |
|---|---|
| Vault parse (programmatic) | 0 |
| JD keyword scoring (programmatic) | 0 |
| Call 1: condense | ~1,500–2,000 |
| Call 2: format | ~2,500–3,000 |
| **Total** | **~4,000–5,000** |
| Previous vault dump approach | ~19,500 |

## Bullet Schema

Bullets are anchored to their originating vault entry. The vault parser carries:
```
{ section: 'EXPERIENCE', header: 'Leidos — Jun 2024 – Aug 2024', bullets: [...], vaultNote: '...' }
```
Call 1 condensation output preserves the entry header in `=== SECTION: ENTRY HEADER ===` blocks. Call 2 places each bullet under its correct entry — bullets cannot float or misattribute.

## How to Run (standalone test)

```bash
# Write a JD to a temp file, then:
node RESUMES/generate_jd_md.js \
  --jd-file /tmp/jd.txt \
  --company "CompanyName" --role "Role Title" \
  --output RESUMES/outputs/_test_resume.md \
  --bullets-out RESUMES/outputs/_test_bullets.md   # optional: inspect intermediate bullets
```

## How It's Called (via recruiter_reengagement.js)

`recruiter_reengagement.js` synthesizes a JD from `--context`, writes it to a temp file, then calls:
```
node generate_jd_md.js --jd-file <tmpfile> --company X --role Y --output RESUMES/outputs/_recruiter_temp.md
```
The temp JD file is deleted after the call. The output MD is then passed to `generate_jd_resume.js` for PDF compilation.

## Args

| Flag | Required | Description |
|---|---|---|
| `--jd-file` | one of | Path to JD text file |
| `--jd` | one of | Inline JD text |
| `--company` | yes | Company name |
| `--role` | yes | Role title |
| `--output` | yes | Output path for resume .md |
| `--bullets-out` | no | Save intermediate condensed bullets (useful for debugging/QA) |

## Files Produced

- `<output>` — full resume markdown ready for PDF compilation
- `<bullets-out>` (optional) — intermediate condensed bullets, one `=== SECTION: HEADER ===` block per entry

## Degree Framing Logic (handled by Claude in call 2)

- SWE / AI roles → "Bachelor of Science in Computer Science"
- Research / health roles → "Bachelor of Science in Computer Science and Biology"

## Keyword Scorer Notes

- Stopwords list in `generate_jd_md.js` covers generic resume/job-posting filler (experience, intern, company, working, etc.)
- Minimum keyword length: 4 chars
- JD keywords deduplicated before scoring
- Scoring counts how many JD keywords appear anywhere in `header + bullets + vaultNote`
- Entries with zero score are still included if they fill out a section (e.g., leadership has only 2 entries total)

## When to Use --bullets-out

Use `--bullets-out` on any new role to QA the intermediate output before running the full pipeline. If bullets are wrong, the problem is in call 1 (condensation prompt or keyword selection). If bullets are right but resume layout is wrong, the problem is in call 2 (formatting prompt).
