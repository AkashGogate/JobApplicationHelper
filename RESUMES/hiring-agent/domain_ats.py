"""
Domain-aware ATS keyword scorer.

Usage:
    python domain_ats.py <pdf_path> --domain <domain>
    python domain_ats.py <pdf_path> --all        # score against all domains

Domain options: swe, aiml, fintech, compbio, healthtech, general
"""

import sys
import os
import json
import argparse
import re
from pathlib import Path

from domain_keywords import DOMAIN_CLUSTERS, DOMAIN_ALIASES


TIER_WEIGHTS = {"critical": 3, "important": 2, "nice_to_have": 1}

GATE_THRESHOLDS = {
    "strong":   80,
    "moderate": 60,
    "weak":     40,
}

# Suffixes to strip when building a stem for prefix matching.
# Ordered longest-first so we strip the most specific suffix.
_STEM_SUFFIXES = [
    "ically", "ization", "ation", "tion", "ical", "ity", "ive",
    "ize", "ing", "ed", "al", "es", "s",
]
_MIN_STEM_LEN = 5  # never truncate below this length


def _stem(word: str) -> str:
    """Strip common English inflection suffixes to produce a matching prefix."""
    for suffix in _STEM_SUFFIXES:
        if word.endswith(suffix) and len(word) - len(suffix) >= _MIN_STEM_LEN:
            return word[: -len(suffix)]
    return word


def _kw_pattern(kw: str) -> str:
    """
    Return a regex that matches the keyword and its morphological variants.

    For multi-word phrases we require an exact match (phrase is already specific).
    For single words we strip the inflection suffix and do prefix matching
    so that e.g. 'statistics' also matches 'statistical'.
    """
    norm = _normalise(kw).strip()
    if " " in norm:
        return r"\b" + re.escape(norm) + r"\b"
    stem = _stem(norm)
    return r"\b" + re.escape(stem)   # prefix match — no trailing \b


def _load_resume_text(pdf_path: str) -> str:
    """
    Load resume text: prefer the existing resume cache JSON,
    fall back to raw PyMuPDF extraction.
    """
    cache_name = os.path.basename(pdf_path).replace(".pdf", "")
    cache_path = f"cache/resumecache_{cache_name}.json"

    if os.path.exists(cache_path):
        data = json.loads(Path(cache_path).read_text(encoding="utf-8"))
        return _json_resume_to_text(data)

    from pdf import PDFHandler
    handler = PDFHandler()
    resume = handler.extract_json_from_pdf(pdf_path)
    if resume:
        return _json_resume_to_text(resume.model_dump())

    # pdf.py routes through pymupdf_rag.to_markdown, whose table detector raises
    # ValueError("min() iterable argument is empty") on every resume this repo
    # produces. Cached resumes never hit it, so the break only shows on a resume
    # scored for the first time. Keyword matching does not need the structured
    # sections that path exists to build, so fall back to flat page text.
    try:
        import pymupdf
        with pymupdf.open(pdf_path) as doc:
            return "\n".join(str(page.get_text("text")) for page in doc)
    except Exception:
        return ""


def _json_resume_to_text(data: dict) -> str:
    parts = []

    def walk(obj):
        if isinstance(obj, dict):
            for v in obj.values():
                walk(v)
        elif isinstance(obj, list):
            for item in obj:
                walk(item)
        elif isinstance(obj, str):
            parts.append(obj)

    walk(data)
    return " ".join(parts).lower()


def _normalise(text: str) -> str:
    return re.sub(r"[^a-z0-9\s/]", " ", text.lower())


def score_domain(resume_text: str, domain_key: str) -> dict:
    """
    Score resume_text against a domain cluster.
    Returns per-tier breakdown + weighted total (0–100).
    """
    cluster = DOMAIN_CLUSTERS[domain_key]
    norm_text = _normalise(resume_text)

    total_weight   = 0
    matched_weight = 0
    tier_results   = {}

    for tier, weight in TIER_WEIGHTS.items():
        keywords = cluster.get(tier, [])
        hits   = []
        misses = []
        for kw in keywords:
            pattern = _kw_pattern(kw)
            if re.search(pattern, norm_text):
                hits.append(kw)
            else:
                misses.append(kw)

        tier_weight_total = len(keywords) * weight
        tier_weight_hit   = len(hits) * weight
        total_weight   += tier_weight_total
        matched_weight += tier_weight_hit

        tier_results[tier] = {
            "weight":  weight,
            "matched": len(hits),
            "total":   len(keywords),
            "hits":    hits,
            "misses":  misses,
            "pct":     round(len(hits) / len(keywords) * 100, 1) if keywords else 0,
        }

    weighted_score = round(matched_weight / total_weight * 100, 1) if total_weight else 0

    gate = "rejected"
    for label, threshold in sorted(GATE_THRESHOLDS.items(), key=lambda x: -x[1]):
        if weighted_score >= threshold:
            gate = label
            break

    return {
        "domain":         domain_key,
        "label":          cluster["label"],
        "weighted_score": weighted_score,
        "gate":           gate,
        "tiers":          tier_results,
    }


def print_domain_report(result: dict, verbose: bool = True):
    gate_icons = {"strong": "✅", "moderate": "🟡", "weak": "🟠", "rejected": "❌"}
    icon = gate_icons.get(result["gate"], "❓")

    print(f"\n{'='*70}")
    print(f"  {icon}  ATS SCORE — {result['label'].upper()}")
    print(f"{'='*70}")
    print(f"  Weighted Score : {result['weighted_score']:.1f} / 100")
    print(f"  ATS Gate       : {result['gate'].upper()}")
    print()

    for tier, data in result["tiers"].items():
        label = tier.replace("_", " ").title()
        bar_fill = int(data["pct"] / 5)
        bar = "█" * bar_fill + "░" * (20 - bar_fill)
        print(f"  {label:<14} [{bar}] {data['pct']:5.1f}%  "
              f"({data['matched']}/{data['total']} × {data['weight']}pt)")

        if verbose and data["misses"]:
            miss_str = ", ".join(data["misses"][:8])
            if len(data["misses"]) > 8:
                miss_str += f" +{len(data['misses']) - 8} more"
            print(f"               ↳ missing: {miss_str}")

    print(f"{'='*70}")


def print_comparison_table(results: list):
    print(f"\n{'='*60}")
    print(f"  ATS KEYWORD MATCH — ALL DOMAINS")
    print(f"{'='*60}")
    print(f"  {'Domain':<18} {'Score':>7}   {'Gate':<10}")
    print(f"  {'-'*18} {'-'*7}   {'-'*10}")
    gate_icons = {"strong": "✅", "moderate": "🟡", "weak": "🟠", "rejected": "❌"}
    for r in sorted(results, key=lambda x: -x["weighted_score"]):
        icon = gate_icons.get(r["gate"], "❓")
        print(f"  {r['label']:<18} {r['weighted_score']:>6.1f}%   {icon} {r['gate']}")
    print(f"{'='*60}")


def main():
    parser = argparse.ArgumentParser(description="Domain-aware ATS keyword scorer")
    parser.add_argument("pdf_path", help="Path to resume PDF")
    parser.add_argument("--domain", "-d", default=None,
                        help="Domain (swe/aiml/fintech/compbio/healthtech/general)")
    parser.add_argument("--all", "-a", action="store_true",
                        help="Score against all domains and show comparison")
    parser.add_argument("--quiet", "-q", action="store_true",
                        help="Suppress missing-keyword lists")
    args = parser.parse_args()

    if not os.path.exists(args.pdf_path):
        print(f"Error: '{args.pdf_path}' not found.")
        sys.exit(1)

    print(f"\nLoading resume: {os.path.basename(args.pdf_path)}")
    resume_text = _load_resume_text(args.pdf_path)

    if not resume_text.strip():
        print("Error: Could not extract text from resume.")
        sys.exit(1)

    if args.all:
        results = []
        for domain_key in DOMAIN_CLUSTERS:
            result = score_domain(resume_text, domain_key)
            results.append(result)
            if not args.quiet:
                print_domain_report(result, verbose=False)
        print_comparison_table(results)
        return

    domain_raw = (args.domain or "swe").lower().strip()
    domain_key = DOMAIN_ALIASES.get(domain_raw)
    if domain_key is None:
        print(f"Unknown domain '{domain_raw}'. Options: {', '.join(DOMAIN_CLUSTERS)}")
        sys.exit(1)

    result = score_domain(resume_text, domain_key)
    print_domain_report(result, verbose=not args.quiet)


if __name__ == "__main__":
    main()
