# RESUMES/ Directory — Claude Session Reference

Script facts, token analysis, and prompt rules for the resume generation pipeline.

---

## Scripts

| Script | Purpose | Args | Outputs |
|--------|---------|------|---------|
| `recruiter_reengagement.js` | Orchestrator: synthesizes JD → calls generate_jd_md.js → email → PDF | `--recruiter-name --recruiter-title --company --position --context` | `outputs/jd/<slot>.pdf`, `outputs/recruiter_email.md` |
| `generate_jd_md.js` | **Shared** JD→resume generator. Emits LaTeX only | `--jd-file <path>` or `--jd "text"`, `--company`, `--role`, `--tex-out <path>` | `.tex` at `--tex-out` |
| `latex_contract.js` | LaTeX preamble, macro contract for the prompt, `validateTex`, `trimLastEntry` | library | — |
| `resume_rules.js` | Canonical BANNED / action-verb lists + spec section loaders | library | — |
| `generate_jd_application.js` | Direct JD orchestrator. ATS pre-check (≥90% exits early). Calls generate_jd_md.js → generate_jd_resume.js. | `--jd-file <path>` or `--jd "text"`, `--company`, `--role`, `[--ats]`, `[--force]` | `outputs/jd/<slot>.pdf` |
| `generate_jd_resume.js` | →PDF step with 8-slot rotation. `--tex` compiles via tectonic and auto-trims to one page | `--tex <path>`, `--company`, `--role` | `outputs/jd/<slot>.pdf` |
| `vault_assembler.js` | Domain bullet generator. Reads vault → domain-filtered bullets → drafts | no JD; domain-based filtering only | `outputs/drafts/<domain>_bullets.md` |
| `generate_latex.js` | Compiler for hand-authored `.md` sources: domain resumes (`--all`/`Domain`) and the Master Vault (`--md <file> --vault`). Not part of the JD pipeline | `[--all \| Domain...]` or `--md <file> [--out <dir>] [--vault]` | `outputs/<name>.tex` + `.pdf` |
| `jd_resume_manager.js` | Slot rotation manager. Tracks 8-slot JD resume rotation + ROSTER.md | required by generate_jd_resume.js | state.json, ROSTER.md |

**Pipeline for recruiter outreach:**
```
recruiter_reengagement.js
  → (synthesize JD from context)
  → generate_jd_md.js --tex-out   # shared LaTeX generation
  → generate_jd_resume.js --tex   # shared PDF compilation + rotation
```

**Pipeline for direct JD application (recommended):**
```
node generate_jd_application.js --jd-file <jd.txt> --company ... --role ...
# or with inline JD:
node generate_jd_application.js --jd "..." --company ... --role ...
```

Resumes are generated as `.tex` only. The markdown intermediate was removed on
2026-09-10. Every other artifact (cover letters, outreach, bullet drafts,
ROSTER, handoffs) stays markdown.

---

## LaTeX-Direct Path (default since 2026-08-23)

Call 2 emits the LaTeX **document body**; `latex_contract.js` supplies the preamble
and validates before tectonic ever runs.

```
generate_jd_application.js
  → generate_jd_md.js --tex-out        # Call 1 bullets → Call 2 LaTeX → Call 3 review → repair loop
  → generate_jd_resume.js --tex        # validate → compile → auto page-fit → slot rotation
```

**Why the preamble is not model-generated.** Every value in it is layout tuning
(negative `\vspace`, margin offsets, macro definitions) with no content decision.
A model re-emitting those drifts silently and the damage only shows after compile.
The split is: preamble mechanical, body content.

**What the model is given** (`promptFormatTex`):
- `BULLET_FORMAT_SPEC.md` §1, §6, §7, §8, §8.1, §11 verbatim
- `DOMAIN_LANGUAGE_SPEC.md` Universal Structure + the matched `§D<n>` + Anti-Patterns
- `macroContract(bucket)` — the five macros, escaping rules, exact section shapes
- the domain's `BANNED_EXEMPTIONS`, when it has any

**Validation before compile** (`validateTex`): required sections, balanced list
macros, banned terms, semicolons (§11.4), unescaped `& % # _`, leaked markdown
(`**`, table rows), word-count band, action verb, impact score. Errors trigger up
to 2 repair calls; unresolved errors write the `.tex` anyway and exit 1.

**Auto page-fit** (`generate_jd_resume.js --tex`): compiles, measures pages with
PyMuPDF, and drops the last Projects entry, then the last Leadership entry, until
it fits or 6 passes elapse. Experience is never trimmed. Every drop is printed —
silent truncation must not look like a resume that simply fit.
**Trim order flipped 2026-11-04** (user rule: keep all Leadership entries when
there's room, cut Leadership only as a last resort) — was Leadership-first.

**Domain buckets.** `classifyJdBucket` gained `Infrastructure`, `LLM_Agents`, and
`FullStack`. Before that, an infra JD silently scored as `SWE_General` because
those buckets existed in `ALL_DOMAINS` and `DOMAIN_LANGUAGE_SPEC.md` but not in the
classifier. `Infrastructure` and `LLM_Agents` are checked before the flat scoring
map: their signal words are a superset of generic backend vocabulary, so a flat
comparison hands every infra JD to `SWE_General` on volume alone.

**Verb-list drift.** `ACTION_VERB_SET` now derives from `resume_rules.ACTION_VERBS`
(the compiler's 54), not the shorter 40-verb prompt string. When they diverged,
Call 1 reported `eliminated` and `extended` as non-action verbs that the compiler
accepts, sending Call 2 to fix non-violations.

**Measured result** (Chainlink Labs Research Intern, `jd_ats.py`): LaTeX path 88.9
STRONG vs 77.8 for both the markdown path and the off-the-shelf `SWE_General.pdf`.

---

## Token Hotspots (resume generation)

Per `generate_jd_md.js` call:

| Input | Size | ~Tokens |
|-------|------|---------|
| Master vault | 75,485 chars | ~19,000 |
| BULLET_FORMAT_SPEC.md (domain section only) | ~7,000 chars | ~1,750 |
| Section format template | ~400 chars | ~100 |
| JD text (synthesized or real) | ~500 chars | ~125 |
| Prompt overhead | ~300 chars | ~75 |
| **Total per call** | | **~21,000 tokens** |

Model: `claude-sonnet-4-6`. Cost: ~$0.03/run (Approach A: 4,000–5,000 tokens, not vault dump). With `--call1-gemma`: ~$0.02/run (Gemma draft replaces Call 1; Sonnet review + format only).

**Future optimization:** Pre-filter vault entries by domain track keywords before sending (same logic as `vault_assembler.js` `entryApplies()`). Could reduce vault from 19K → 8–10K tokens. Not yet implemented — correctness first.

---

## Known Mistake Patterns

### 1. Claude injects preamble despite "output ONLY markdown" instruction
**Symptom:** First few lines are explanation text ("Here is the tailored resume for...").  
**Current fix:** Insight block stripping in `callClaude()`. Not 100% reliable.  
**Better fix:** Add `---START---` sentinel to prompt and strip everything before it in output.

### 2. Bullet word count drift (>20 words)
**Symptom:** Bullets run long, especially for technical projects.  
**Cause:** Claude optimizes for meaning, not character count.  
**Fix:** Prompt already enforces ≤20 words. If violations recur, add post-processing word count filter.

### 3. Format reference noise
**Previous mistake:** Sent entire `Gogate_Akash_SWE_General.md` (~6.5K chars) as "format reference."  
**Problem:** Added 1.6K tokens of resume *content* (not format), causing Claude to reproduce existing bullets verbatim instead of tailoring.  
**Current fix:** Replaced with a compact `SECTION_FORMAT` template (~400 chars) showing only structural patterns.

### 4. insight block leakage
**Symptom:** `★ Insight ─────────` blocks appear in resume output.  
**Cause:** Claude Code explanatory mode hooks inject these into `claude -p` subprocess output.  
**Current fix:** Line-by-line skip in `callClaude()` — sets `skip=true` on Insight header, `skip=false` on `───` terminator line.  
**Residual risk:** If insight block terminator is the same pattern as resume content (unlikely), stripping may clip resume lines.

### 5. `--append-system-prompt` causes ETIMEDOUT
**Do NOT add this flag** to any `claude -p` invocation. Causes immediate hang regardless of prompt size.

---

## callClaude() Implementation

Both `generate_jd_md.js` and `recruiter_reengagement.js` use:
```
execSync('"<CLAUDE_BIN>" -p --model <model> < "<tmpfile>"', { shell: '/bin/zsh', timeout: 300000 })
```

Key points:
- Write prompt to temp file, redirect via `< file` — NOT via stdin option (causes ETIMEDOUT on large prompts)
- Shell must be `/bin/zsh` (not default shell) — claude binary resolves aliases correctly
- `maxBuffer: 10 * 1024 * 1024` — resume output can be 3–5K chars, default 1MB is fine but generous headroom

---

## Voice Rules (email generation)

Enforced in `generateEmail()` prompt. No exceptions:
- No em dashes (— or --)
- No tricolons (A, B, and C parallel lists)
- First person throughout
- No AI vocabulary: delve, robust, comprehensive, meticulous, at its core, it's worth noting
- No filler: passionate about, leveraged, synergy, impactful, seamlessly
- No pleasantry openers
- 150–200 words total

---

## Pre-Run Checklist

```bash
# Check session limit not hit
/Users/agogate/.local/bin/claude -p --model claude-haiku-4-5-20251001 <<< "ping" 

# Run recruiter outreach
node RESUMES/recruiter_reengagement.js \
  --recruiter-name "Name" \
  --recruiter-title "Title" \
  --company "Company" \
  --position "Role" \
  --context "3-4 sentence research context"
```

---

## Watermark / AI-mark Cleaning

Service runs on **`http://127.0.0.1:8934`** — NOT the skill-documented default `8765`.

**Layer B (statistical rewrite / humanization) is DISABLED for all resume files.** Run Layer A (invisible Unicode) and container/metadata cleaning only.

Rewriting a bullet breaks three coupled constraints at once: `impact_score.js` force, `bold_score.js` span significance, and the `effWidth()` line-fill band (warn <105, hard `[WRAP]` error >116). Measured cost on two real bullets: impact 38→28, all bold spans destroyed, `eff` 107→134 — past the WRAP ceiling. Two bullets would break the audit and the one-page guarantee.

There is also nothing to remove: all 15 corpus files score `confidence_level: CLEAN`, `ai_ngram_density: 0.0`, `matched_markers: []`. Low `burstiness_cv` (0.41–0.56) is a **required invariant** of the one-page format, not an AI tell — do not "fix" it.

`/capabilities` on this instance reports `exiftool: false`, `qpdf: false`, so PDF metadata stripping is degraded best-effort, not a real strip.
