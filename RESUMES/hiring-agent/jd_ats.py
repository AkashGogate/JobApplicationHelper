#!/usr/bin/env python3
"""
jd_ats.py — JD-specific ATS keyword scorer.

Primary extraction strategy: curated tech-term regex (whitelist), not
bag-of-words. Eligibility boilerplate and company prose are invisible.

Section tier assignment:
  Critical    — Basic Qualifications / Required / Must-Have
  Important   — Preferred Qualifications / What You'll Do / Responsibilities
  Nice-to-Have — Company description / tech stack preamble / training sections

Usage:
    python jd_ats.py <resume_pdf> --jd-file <jd.txt>
    python jd_ats.py <resume_pdf> --jd "inline JD text"
"""

import sys
import re
import argparse
from pathlib import Path

try:
    import pymupdf
except ImportError:
    print("Error: pymupdf not installed. Run: pip3 install pymupdf")
    sys.exit(1)

# ── Section header tier detection ────────────────────────────────────────────
# Critical = mandatory requirements only. "Preferred" goes to Important.
_CRITICAL_HEADERS = re.compile(
    r"(basic qualifications?|required qualifications?|minimum qualifications?"
    r"|what we.?re looking for|must.have|required skills?"
    # Startup/modern phrasings — "What You'll Bring" style headers carry the
    # mandatory requirements just as often as "Required Qualifications" does.
    r"|what you.?ll bring|what you.?ll need|what we need|who we.?re hiring"
    r"|about you|you must have|(?<!preferred )requirements?)",
    re.IGNORECASE
)
_IMPORTANT_HEADERS = re.compile(
    r"(preferred\s+\w+|nice.to.have|bonus"
    r"|additional qualifications?|what you.?ll do|responsibilities"
    r"|you will|duties|day.to.day)",
    re.IGNORECASE
)
_SKIP_HEADERS = re.compile(
    r"(about us|about the (role|company|team)|benefits?|perks?"
    r"|compensation|equal opportunity|salary|pay range)",
    re.IGNORECASE
)

# Lines that are eligibility/legal boilerplate — skip entirely
_ELIGIBILITY_LINE = re.compile(
    r"(currently pursuing|bachelor|pursuing a|degree or higher|graduation"
    r"|must be continuing|course of study|immigration|sponsor|work authorization"
    r"|f-1|h1b|opt|j-1|\btn\b|\bo-1\b|employment authorization"
    r"|full.time annual|\bsalary\b|minimum.*maximum|pay range|annualized"
    r"|equal opportunity|drug.free|criminal|applications? for a minimum"
    r"|\bhybrid\b.*model|in-person attendance|continental united states"
    r"|offer letter|documentation.*recruiter|transcript|degree audit"
    r"|program eligibility|start dates?.*following|evaluated for)",
    re.IGNORECASE
)

# ── Curated tech-term whitelist ───────────────────────────────────────────────
# Primary extraction method. Matches recognized languages, frameworks, tools,
# concepts. Non-technical JD prose is invisible to the scorer by design.
_TECH_RE = re.compile(
    r'(?i)\b('
    # Languages (explicit, order matters for partial-match safety)
    r'javascript|typescript|python|golang|kotlin|ruby|php|swift|perl'
    r'|scala|clojure|haskell|c\+\+|c/c\+\+|c#|\.net|asp\.net'
    r'|pl/sql|nosql|bash|shell\s*scripts?|powershell|objective.?c|visual\s*basic'
    r'|html|css|xml|json|uml|sql|java'
    # Web frameworks / libraries
    r'|react(?:\.js)?|angular(?:\.js)?|vue(?:\.js)?|next(?:\.js)?'
    r'|node(?:\.js)?|express(?:\.js)?|svelte'
    r'|spring(?:\s+boot)?|django|flask|fastapi|rails|laravel'
    # Cloud & infra
    r'|kubernetes|docker|aws|gcp|azure|terraform|jenkins|helm|istio'
    r'|kafka|rabbitmq|redis|elasticsearch|nginx|vault'
    # Databases
    r'|postgresql|mysql|mongodb|cassandra|dynamodb|sqlite|duckdb|supabase'
    r'|pinecone|qdrant|neo4j'
    # Patterns, concepts, methodologies
    r'|rest(?:ful)?(?:\s+api)?|graphql|grpc|microservice|ci/cd|devops|agile|scrum'
    r'|open\s+source|big\s+data|data\s+pipeline'
    # ML / AI
    r'|machine\s+learning|deep\s+learning|neural\s+network|reinforcement\s+learning'
    r'|pytorch|tensorflow|scikit.learn|cuda|llm|rag|transformer'
    r'|ai.powered|ai\s+tool|ai\s+coding|generative\s+ai|natural\s+language'
    r'|computer\s+vision'
    # LLM application stack — longer alternatives first so the specific
    # multi-word term wins over its single-word prefix.
    r'|langchain|langgraph|llamaindex|llama\s*index|huggingface|hugging\s+face'
    r'|agent\s+orchestration|agentic|ai\s+agent'
    r'|retrieval\s+pipeline|retrieval\s+augmented|retrieval'
    r'|vector\s+database|vector\s+db|embedding|semantic\s+search'
    r'|prompt\s+engineering|prompting|few.shot|chain.of.thought'
    r'|function\s+calling|tool\s+use|structured\s+output'
    r'|fine.tuning|model\s+serving|inference|quantization'
    r'|evaluation\s+framework|benchmark|guardrail|hallucination'
    r'|openai|anthropic|claude|ollama|mistral|llama'
    r'|weaviate|chroma|faiss|milvus'
    # Domain: healthcare / life sciences
    r'|\bemr\b|\behr\b|hipaa|clinical|healthcare|health\s+tech|biomedical'
    r'|bioinformatics|genomics|medical'
    # Data engineering / modern analytics
    r'|pandas|numpy|airflow|dbt|snowflake|databricks|pyspark|jax|keras|opencv'
    # Testing / automation
    r'|pytest|jest|playwright|selenium|puppeteer'
    # Platform / systems
    r'|linux|unix|ios|android|mobile'
    r'|git(?:hub\s+actions?|lab\s+ci/cd)?'
    r'|spark|hadoop|flink'
    r'|security|encryption|oauth|jwt'
    r'|algorithm|data\s+structure|system\s+design|object.oriented'
    r'|full.?stack|back.?end|front.?end'
    # Systems / crypto / observability — Rust and the on-chain vocabulary were
    # invisible to the whitelist, so a DeFi JD scored as if its most
    # differentiating requirement did not exist.
    r'|rust|solana|blockchain|web3|smart\s+contract|defi|on.chain'
    r'|observability|monitoring|order\s+book|low.latency|high.throughput'
    r')\b',
    re.IGNORECASE
)

# Supplemental phrase patterns for multi-word tech concepts not caught by _TECH_RE
_PHRASE_RE = re.compile(
    r'\b('
    r'go(?=,|\s|$)|\bgo\b'   # standalone "Go" language — careful with word boundary
    r'|c\+\+|c/c\+\+'
    r'|rest\s+api|restful\s+api'
    r'|ai\s+tool(?:ing)?|interactive\s+ai'
    r'|open\s+source|full\s+stack'
    r'|code\s+completion|code\s+quality'
    r')',
    re.IGNORECASE
)

# Inflection suffixes — mirrors domain_ats.py
_STEM_SUFFIXES = [
    "ically", "ization", "ation", "tion", "ical", "ity", "ive",
    "ize", "ing", "ed", "al", "es", "s",
]
_MIN_STEM_LEN = 5


def _stem(word):
    if word.endswith("ies") and len(word) - 3 >= 4:
        return word[:-3] + "y"
    for suffix in _STEM_SUFFIXES:
        if word.endswith(suffix) and len(word) - len(suffix) >= _MIN_STEM_LEN:
            return word[: -len(suffix)]
    return word


def _normalise(text):
    return re.sub(r"[^a-z0-9\s/#+.]", " ", text.lower())


def _kw_pattern(kw):
    norm = _normalise(kw).strip()
    if norm in ("c/c++", "c++"):
        return r"c(?:/c)?\+\+"
    if norm == "go":
        # Match standalone "go" or "golang" but not "going", "google", etc.
        return r'(?:^|\s|,|\()go(?:lang)?(?=$|\s|,|\)|\.)'
    if norm == ".net":
        return r'\.net'
    if norm == "nosql":
        return r'nosql|no.sql'
    if norm == "rest api" or norm == "restful api":
        return r'rest(?:ful)?(?:\s+api)'
    if " " in norm:
        return r"\b" + re.escape(norm) + r"(?:s|ing|ed)?\b"
    stem = _stem(norm)
    return r"\b" + re.escape(stem)


def _extract_tech_terms(text):
    """Extract recognized tech terms from a JD section text."""
    found = set()
    for m in _TECH_RE.finditer(text):
        term = m.group(0).strip().lower()
        # Normalize common variants
        if term in ("golang",):
            term = "go"
        if term in ("c/c++",):
            term = "c++"
        found.add(term)
    for m in _PHRASE_RE.finditer(text):
        term = m.group(0).strip().lower()
        if re.match(r'^go$', term, re.IGNORECASE):
            found.add("go")
    return found


def parse_jd_tiers(jd_text):
    """
    Parse JD into tiers using curated tech-term extraction.
    Critical   = Basic Qualifications (skills only, not eligibility boilerplate)
    Important  = Preferred Qualifications + Responsibilities
    Nice-to-Have = Company description, tech stack mentions, training sections
    """
    # Split on sentence/colon boundaries before tiering. Real JD text is often
    # pasted as run-on paragraphs ("Qualifications: ...bachelor's...Java...AWS...");
    # operating at the raw physical-line level means one eligibility phrase or
    # one header keyword anywhere in that paragraph swallows every real skill
    # keyword sitting next to it. Sentence-level granularity keeps the damage
    # scoped to the one clause that actually triggered it.
    _SENTENCE_SPLIT = re.compile(r"(?<=[.:;])\s+")
    lines = []
    for raw_line in jd_text.splitlines():
        lines.extend(p for p in _SENTENCE_SPLIT.split(raw_line) if p.strip())
    current_tier = "nice_to_have"  # preamble / company description
    tier_texts = {"critical": [], "important": [], "nice_to_have": []}

    for line in lines:
        stripped = line.strip()
        if not stripped:
            continue
        # Detect section header — check before eligibility filter.
        # Headers can share a line with their content ("Responsibilities: build X"),
        # so keep whatever follows the matched phrase instead of dropping the line.
        # Only trust a match near the line's start — a keyword like "requirements"
        # showing up mid-paragraph ("...analyze business requirements...") is body
        # text, not a heading, and must not hijack the tier or truncate the line.
        HEADER_MAX_START = 5
        candidates = [
            (m, tier) for m, tier in (
                (_CRITICAL_HEADERS.search(stripped), "critical"),
                (_IMPORTANT_HEADERS.search(stripped), "important"),
                (_SKIP_HEADERS.search(stripped), "nice_to_have"),
            )
            if m and m.start() <= HEADER_MAX_START
        ]
        if candidates:
            header_match, tier = min(candidates, key=lambda c: c[0].start())
            current_tier = tier
            remainder = stripped[header_match.end():].lstrip(" :–-")
            if remainder and not _ELIGIBILITY_LINE.search(remainder):
                tier_texts[current_tier].append(remainder)
            continue
        # Skip eligibility/legal boilerplate lines regardless of tier
        if _ELIGIBILITY_LINE.search(stripped):
            continue
        tier_texts[current_tier].append(stripped)

    tiers = {"critical": [], "important": [], "nice_to_have": []}
    seen = set()

    for tier in ("critical", "important", "nice_to_have"):
        text_block = " ".join(tier_texts[tier])
        terms = _extract_tech_terms(text_block)
        for term in sorted(terms):
            if term not in seen:
                seen.add(term)
                tiers[tier].append(term)

    return tiers


def extract_resume_text(pdf_path):
    doc = pymupdf.open(pdf_path)
    return " ".join(page.get_text() for page in doc)


TIER_WEIGHTS = {"critical": 3, "important": 2, "nice_to_have": 1}
GATE_THRESHOLDS = {"strong": 75, "moderate": 55, "weak": 35}


def score_resume_vs_jd(resume_text, jd_tiers):
    norm_resume = _normalise(resume_text)
    total_weight = 0
    matched_weight = 0
    tier_results = {}

    for tier, weight in TIER_WEIGHTS.items():
        keywords = jd_tiers.get(tier, [])
        if not keywords:
            tier_results[tier] = {"matched": 0, "total": 0, "hits": [], "misses": [], "pct": 0}
            continue
        hits, misses = [], []
        for kw in keywords:
            pat = _kw_pattern(kw)
            if re.search(pat, norm_resume, re.MULTILINE):
                hits.append(kw)
            else:
                misses.append(kw)
        tw_total = len(keywords) * weight
        tw_hit   = len(hits) * weight
        total_weight   += tw_total
        matched_weight += tw_hit
        tier_results[tier] = {
            "weight":  weight,
            "matched": len(hits),
            "total":   len(keywords),
            "hits":    hits,
            "misses":  misses,
            "pct":     round(len(hits) / len(keywords) * 100, 1),
        }

    score = round(matched_weight / total_weight * 100, 1) if total_weight else 0
    gate = "rejected"
    for label, threshold in sorted(GATE_THRESHOLDS.items(), key=lambda x: -x[1]):
        if score >= threshold:
            gate = label
            break
    return score, gate, tier_results


def print_report(score, gate, tier_results, pdf_name):
    gate_icons = {"strong": "✅", "moderate": "\U0001f7e1", "weak": "\U0001f7e0", "rejected": "❌"}
    icon = gate_icons.get(gate, "❓")
    print(f"\n{'='*68}")
    print(f"  {icon}  JD-SPECIFIC ATS SCORE — {pdf_name}")
    print(f"{'='*68}")
    print(f"  Weighted Score : {score:.1f} / 100")
    print(f"  ATS Gate       : {gate.upper()}")
    print()
    labels = {"critical": "Critical", "important": "Important", "nice_to_have": "Nice-to-Have"}
    for tier in ("critical", "important", "nice_to_have"):
        d = tier_results.get(tier, {})
        if not d.get("total"):
            continue
        bar_fill = int(d["pct"] / 5)
        bar = "█" * bar_fill + "░" * (20 - bar_fill)
        print(f"  {labels[tier]:<14} [{bar}] {d['pct']:5.1f}%  "
              f"({d['matched']}/{d['total']} × {d['weight']}pt)")
        if d["misses"]:
            miss_str = ", ".join(d["misses"][:10])
            if len(d["misses"]) > 10:
                miss_str += f" +{len(d['misses'])-10} more"
            print(f"               ↳ missing: {miss_str}")
        if d["hits"]:
            hit_str = ", ".join(d["hits"][:8])
            if len(d["hits"]) > 8:
                hit_str += f" +{len(d['hits'])-8} more"
            print(f"               ✔ matched: {hit_str}")
    print(f"{'='*68}\n")


def main():
    parser = argparse.ArgumentParser(description="JD-specific ATS keyword scorer")
    parser.add_argument("pdf_path", help="Path to resume PDF")
    parser.add_argument("--jd-file", help="Path to JD text file")
    parser.add_argument("--jd",      help="Inline JD text")
    parser.add_argument("--debug",   action="store_true", help="Print extracted JD tier keywords")
    args = parser.parse_args()

    if not args.jd_file and not args.jd:
        print("Error: provide --jd-file or --jd")
        sys.exit(1)

    jd_text = Path(args.jd_file).read_text(encoding="utf-8") if args.jd_file else args.jd
    resume_text = extract_resume_text(args.pdf_path)

    tiers = parse_jd_tiers(jd_text)

    if args.debug:
        print("\n── JD Tier Extraction ──")
        for tier, kws in tiers.items():
            print(f"  {tier}: {kws}")
        print()

    score, gate, tier_results = score_resume_vs_jd(resume_text, tiers)
    print_report(score, gate, tier_results, Path(args.pdf_path).name)


if __name__ == "__main__":
    main()
