#!/usr/bin/env python3
"""
jd_fit.py — JD-aware resume fit scorer (Ollama).

Complements the two existing scorers:
  score.py   — upstream HackerRank rubric, Ollama, NO JD input (generic strength)
  jd_ats.py  — local, JD-aware, regex keyword overlap only (cannot reason)
  jd_fit.py  — local, JD-aware, Ollama (reads meaning, not literal strings)

Unlike jd_ats.py this recognises that "built a React dashboard" satisfies a
"frontend experience" requirement. Unlike score.py the JD is actually read.

Resume text is extracted with pymupdf directly rather than pdf.py's
extract_json_from_pdf(), which spends ~6 LLM calls (~90s) rebuilding structured
sections this prompt does not need. One call per resume instead.

Usage:
    python3 jd_fit.py <resume_pdf> --jd-file <jd.txt>
    python3 jd_fit.py --all --jd-file <jd.txt>
    python3 jd_fit.py <resume_pdf> --jd-file <jd.txt> --samples 3
"""

import sys
import json
import argparse
import statistics
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

try:
    import pymupdf
except ImportError:
    print("Error: pymupdf not installed. Run: pip3 install pymupdf")
    sys.exit(1)

from llm_utils import initialize_llm_provider, extract_json_from_response
from prompt import DEFAULT_MODEL

# Deterministic sampling. Upstream uses temperature 0.1 for gemma3:4b, which
# produced a 16-point spread across repeat runs of an identical PDF in
# resume_evaluations.csv. Ranking resumes needs a stable comparator.
_OPTIONS = {"temperature": 0.0, "top_p": 0.9}

# ── Scoring ──────────────────────────────────────────────────────────────────
# The model is never asked for a score. Asking a 4B model for an absolute
# 0-100 rating collapses to a modal answer (an earlier revision returned
# exactly 70 for eight different resumes). Instead it makes one binary-ish
# judgement per requirement, and the total is computed here.
_REQ_WEIGHT = 3      # stated must-have
_PREF_WEIGHT = 1     # preferred / nice-to-have
_WORDING_CREDIT = 0.5   # capability present, JD's vocabulary absent
_INFERRED_CREDIT = 0.25  # work described logically entails the skill

_SYSTEM = (
    "You assess resumes against job descriptions. You are strict and concrete, "
    "you quote evidence verbatim from the resume, and you reply with valid JSON only."
)

# Stage 1 — run ONCE per JD, reused for every resume. Keeps the requirement
# list identical across resumes so the comparison is apples-to-apples.
_EXTRACT_PROMPT = """Read the job description and list the concrete, checkable
requirements a candidate is evaluated on.

Rules:
- Include skills, technologies, domains and experience types.
- EXCLUDE location, salary, benefits, visa/eligibility, degree status, and
  personality traits ("collaborative", "curious", "low-ego").
- Mark "required" if stated as a must-have or listed under what the candidate
  must bring; otherwise "preferred".
- 8 to 16 items. Each "item" is at most 6 words.

Return ONLY:
{{"requirements": [{{"item": "", "tier": "required"}}]}}

=== JOB DESCRIPTION ===
{jd}
"""

# Stage 2 — per resume. One small judgement per requirement, no scoring.
_JUDGE_PROMPT = """For EACH requirement below, decide how the resume covers it.

Verdicts (in order of strength):
- "met"      — resume explicitly shows this using recognisable terms or close synonyms.
               Quote the verbatim proof.
- "wording"  — candidate clearly does this but the resume uses different vocabulary.
               Example: req "frontend experience", resume "built a React dashboard".
               Neither the keyword nor a synonym appears, but the activity is the same.
               Quote the verbatim proof.
- "inferred" — the work described logically entails the skill/technology, even though
               neither the keyword nor any synonym appears. The connection must be
               direct and unambiguous, not a stretch.
               Examples:
                 req "Docker containerization" → resume "deployed microservices on EKS"
                 req "SQL" → resume "built a DuckDB analytics pipeline"
                 req "data pipelines" → resume "ingested 10M records nightly via ETL"
               Quote the verbatim phrase that implies the requirement.
- "missing"  — no evidence anywhere, even by implication. proof must be "".

Never mark "met", "wording", or "inferred" without a verbatim quote from the resume.
Return a verdict for every requirement, in the same order.

Return ONLY:
{{"judgements": [{{"item": "", "verdict": "met", "proof": ""}}]}}

=== REQUIREMENTS ===
{requirements}

=== RESUME ===
{resume}
"""


def extract_resume_text(pdf_path):
    doc = pymupdf.open(pdf_path)
    try:
        return "\n".join(page.get_text() for page in doc)
    finally:
        doc.close()


def _ask(provider, prompt):
    resp = provider.chat(
        model=DEFAULT_MODEL,
        messages=[
            {"role": "system", "content": _SYSTEM},
            {"role": "user", "content": prompt},
        ],
        options=_OPTIONS,
        format="json",
    )
    return json.loads(extract_json_from_response(resp["message"]["content"]))


def extract_requirements(provider, jd_text):
    """Stage 1: JD -> checkable requirement list. Run once per JD."""
    data = _ask(provider, _EXTRACT_PROMPT.format(jd=jd_text))
    reqs = []
    for r in data.get("requirements", []):
        if not isinstance(r, dict) or not r.get("item"):
            continue
        item_text = str(r["item"]).strip()
        # Small models often set tier="preferred" even when the item text itself
        # contains "required". Trust the item text over the tier field.
        model_tier = r.get("tier", "")
        if model_tier == "required" or "required" in item_text.lower():
            tier = "required"
            item_text = item_text.replace(" required", "").replace(" Required", "").strip()
        else:
            tier = "preferred"
        reqs.append({"item": item_text, "tier": tier})
    return reqs


def judge(provider, resume_text, requirements):
    """Stage 2: verdict per requirement. The model never sees a score."""
    listing = "\n".join(
        f"- {r['item']} [{r['tier']}]" for r in requirements
    )
    data = _ask(provider, _JUDGE_PROMPT.format(
        requirements=listing, resume=resume_text))

    # Match verdicts back to requirements by position, falling back to name,
    # since a small model occasionally drops or reorders entries.
    raw = [j for j in data.get("judgements", []) if isinstance(j, dict)]
    by_name = {str(j.get("item", "")).strip().lower(): j for j in raw}
    out = []
    for i, req in enumerate(requirements):
        j = by_name.get(req["item"].lower()) or (raw[i] if i < len(raw) else {})
        verdict = j.get("verdict", "missing")
        if verdict not in ("met", "wording", "inferred", "missing"):
            verdict = "missing"
        proof = str(j.get("proof", "") or "")
        # A claimed match with no quoted proof is not a match.
        if verdict in ("met", "wording", "inferred") and not proof.strip():
            verdict = "missing"
        out.append({**req, "verdict": verdict, "proof": proof})
    return out


def total_score(judgements):
    """Deterministic aggregation. Computed here, never by the model."""
    earned = possible = 0.0
    for j in judgements:
        w = _REQ_WEIGHT if j["tier"] == "required" else _PREF_WEIGHT
        possible += w
        if j["verdict"] == "met":
            earned += w
        elif j["verdict"] == "wording":
            earned += w * _WORDING_CREDIT
        elif j["verdict"] == "inferred":
            earned += w * _INFERRED_CREDIT
    return round(100 * earned / possible) if possible else 0


def evaluate(provider, pdf_path, requirements, samples=1):
    resume_text = extract_resume_text(pdf_path)
    runs, totals = [], []
    for _ in range(samples):
        try:
            j = judge(provider, resume_text, requirements)
        except (json.JSONDecodeError, KeyError, TypeError) as exc:
            print(f"  ⚠️  parse failure on {Path(pdf_path).name}: {exc}")
            continue
        runs.append(j)
        totals.append(total_score(j))
    if not runs:
        return None, None, None
    # Median run represents the file; a mean would let one malformed sample
    # drag a ranking that exists to be compared across files.
    mid = totals.index(statistics.median_low(totals))
    spread = max(totals) - min(totals) if len(totals) > 1 else 0
    return runs[mid], totals[mid], spread


def print_report(result, total, spread, name):
    gate = (
        "STRONG" if total >= 75 else
        "MODERATE" if total >= 55 else
        "WEAK" if total >= 35 else "POOR"
    )
    print("=" * 70)
    print(f"  JD FIT — {name}")
    print("=" * 70)
    suffix = f"   (spread across samples: {spread})" if spread else ""
    print(f"  Fit Score : {total} / 100     [{gate}]{suffix}")

    req = [j for j in result if j["tier"] == "required"]
    met = sum(1 for j in req if j["verdict"] == "met")
    word = sum(1 for j in req if j["verdict"] == "wording")
    inferred = sum(1 for j in req if j["verdict"] == "inferred")
    missing = len(req) - met - word - inferred
    print(f"  Must-haves: {met} met, {word} wording gap, "
          f"{inferred} inferred, {missing} missing  (of {len(req)})")
    print()

    for label, verdict, icon in (
        ("MET", "met", "✔"),
        ("WORDING GAPS — skill present, resume uses different vocab", "wording", "✏️"),
        ("INFERRED — work implies skill but keyword absent", "inferred", "~"),
        ("MISSING — no evidence in resume", "missing", "❌"),
    ):
        rows = [j for j in result if j["verdict"] == verdict]
        if not rows:
            continue
        print(f"  {icon}  {label}:")
        for j in rows:
            tier = "!" if j["tier"] == "required" else " "
            line = f"       {tier} {j['item']}"
            if j["proof"]:
                line += f"  ←  {j['proof'][:90]}"
            print(line)
        print()
    print("=" * 70)


def main():
    parser = argparse.ArgumentParser(description="JD-aware resume fit scorer")
    parser.add_argument("pdf_path", nargs="?", help="Resume PDF")
    parser.add_argument("--all", action="store_true",
                        help="Score every PDF in ../outputs/")
    parser.add_argument("--jd-file", help="Path to JD text file")
    parser.add_argument("--jd", help="Inline JD text")
    parser.add_argument("--samples", type=int, default=1,
                        help="Runs per resume; >1 reports spread")
    args = parser.parse_args()

    if args.jd_file:
        jd_text = Path(args.jd_file).read_text()
    elif args.jd:
        jd_text = args.jd
    else:
        parser.error("provide --jd-file or --jd")

    if args.all:
        outputs = Path(__file__).resolve().parent.parent / "outputs"
        pdfs = sorted(p for p in outputs.glob("*.pdf")
                      if p.name != "Gogate_Akash_Master_Vault.pdf")
    elif args.pdf_path:
        pdfs = [Path(args.pdf_path)]
    else:
        parser.error("provide a resume PDF or --all")

    provider = initialize_llm_provider(DEFAULT_MODEL)

    # Extracted once so every resume is judged against an identical list.
    requirements = extract_requirements(provider, jd_text)
    if not requirements:
        print("Error: no requirements extracted from JD.")
        sys.exit(1)
    n_req = sum(1 for r in requirements if r["tier"] == "required")
    print(f"  Requirements extracted: {len(requirements)} "
          f"({n_req} required, {len(requirements) - n_req} preferred)")
    for r in requirements:
        print(f"    [{r['tier'][:4]}] {r['item']}")
    print()

    ranking = []
    for pdf in pdfs:
        result, total, spread = evaluate(provider, str(pdf), requirements,
                                         args.samples)
        if result is None:
            continue
        ranking.append((total, pdf.name, result))
        if not args.all:
            print_report(result, total, spread, pdf.name)
        else:
            print(f"  {total:>3}/100  {pdf.name}")

    if args.all and ranking:
        ranking.sort(reverse=True, key=lambda x: x[0])
        print()
        print("=" * 70)
        print("  RANKING")
        print("=" * 70)
        for total, name, _ in ranking:
            print(f"  {total:>3}/100  {name}")
        print()
        best_total, best_name, best = ranking[0]
        print(f"  ► BEST FIT: {best_name} ({best_total}/100)")
        print()
        print_report(best, best_total, 0, best_name)


if __name__ == "__main__":
    main()
