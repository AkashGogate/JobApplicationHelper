#!/usr/bin/env node
'use strict';
// bold_score.js — graded per-term bolding significance (replaces the §11.1 category ban)
//
// §11.1 tried to decide bolding by category membership: products yes, languages and
// acronyms no, metrics no. That misclassifies both directions. `**5**` is a metric and
// carries nothing; `**MCP**` is an acronym and carries the whole bullet. Category is the
// wrong axis — significance to *this* bullet is the right one.
//
// Four summed channels:
//   A Distinctiveness (0-45)  named product vs generic language vs bare category
//   B Rarity          (0-15)  inverse frequency across distinct corpus bullets
//   C Bullet load     (0-20)  share of the bullet's meaning the term carries
//   D Metric force    (0-30)  numeric spans: unit/delta/magnitude vs bare digit
//
// Rarity is deliberately the weakest channel. Bullets are replicated with light rewording
// across all 14 domains, so document frequency measures how many domains reuse a claim, not
// how distinctive the term is. Weighted heavily it demotes Kafka and Kubernetes, which is
// backwards. Product identity carries the decision; rarity only breaks ties.
//
// Usage: const { scoreTerm, BOLD_MIN } = require('./bold_score');

const fs   = require('fs');
const path = require('path');

const BOLD_MIN       = 30;  // below this a span is decoration, not signal
const MAX_PER_BULLET = 4;   // bold-everything reads as bold-nothing

// Generic language names carry no product identity (§11.1). TypeScript is deliberately
// absent: the spec lists it as bold-worthy and it reads as a named ecosystem, not a
// bare language, so it falls through to the heuristics instead of being pinned low.
const LANGUAGES = new Set(['python', 'r', 'sql', 'java', 'c++', 'bash', 'rust', 'glsl', 'c', 'go']);

// Categories describe a class of thing rather than naming one instance of it.
const CATEGORIES = new Set([
  'llm', 'nlp', 'rag', 'cv', 'dp', 'ci/cd', 'ar', 'vr', 'rest', 'rest api', 'api',
  'ml', 'ai', 'etl', 'crud', 'orm', 'ide', 'ui', 'ux',
]);

// ── Corpus statistics ────────────────────────────────────────────────────────
let _corpus = null;
function corpus(dir) {
  if (_corpus) return _corpus;
  const base = dir || __dirname;
  const bullets = new Set();          // deduped bullet text across all domains
  for (const f of fs.readdirSync(base)) {
    if (!/^Gogate_Akash_.*\.md$/.test(f) || /Master_Vault/.test(f)) continue;
    let inTech = false;
    for (const raw of fs.readFileSync(path.join(base, f), 'utf8').split('\n')) {
      const line = raw.trim();
      if (line.startsWith('## ')) { inTech = line.slice(3).trim() === 'TECHNOLOGIES'; continue; }
      if (inTech || !line.startsWith('- ')) continue;
      bullets.add(line.slice(2).replace(/\*\*/g, '').trim());
    }
  }
  _corpus = [...bullets];
  return _corpus;
}

function docFreq(term, dir) {
  const t = term.toLowerCase();
  return corpus(dir).filter(b => b.toLowerCase().includes(t)).length;
}

// ── Channels ─────────────────────────────────────────────────────────────────
const STOPWORDS = new Set(['a','an','the','of','in','on','at','for','to','with','via','and','&','per','across','by','from','over','as','into']);

function isNumeric(term) {
  return /^[~<>]?[\d]/.test(term) || /^\d/.test(term.replace(/[~<>≈]/g, ''));
}

function distinctiveness(term) {
  const t = term.toLowerCase().trim();
  if (isNumeric(term))   return 0;    // metricForce owns numeric spans instead
  if (LANGUAGES.has(t))  return 3;    // every candidate lists these; naming one is not a signal
  if (CATEGORIES.has(t)) return 2;    // names a class, not an instance
  let s = 28;                          // proper-noun product floor: Kafka, Istio, Claude, Docker
  if (/[a-z][A-Z]/.test(term))                    s += 8;   // CamelCase: MongoDB, ZaiNAr, FastAPI
  if (/\d/.test(term) && /[a-zA-Z]/.test(term))   s += 7;   // versioned: GPT-4o, Qwen-2.5-7B
  if (/\.(js|py|cpp|ai|io)\b/i.test(term))        s += 6;   // Cytoscape.js, whisper.cpp
  if (/^[A-Z][a-z]+ [A-Z]/.test(term))            s += 5;   // Groq Llama, Android ATAK, AWS S3
  if (/^[A-Z][A-Z&]+$/.test(term))                s += 4;   // MCP, W&B — named, short
  return Math.min(45, s);
}

function rarity(term, dir) {
  const n = corpus(dir).length;
  const df = Math.max(1, docFreq(term, dir));
  const ratio = df / n;
  if (ratio <= 0.01) return 15;
  if (ratio <= 0.03) return 12;
  if (ratio <= 0.06) return 8;
  if (ratio <= 0.10) return 5;
  if (ratio <= 0.18) return 2;
  return 0;
}

function bulletLoad(term, bulletPlain) {
  const words = bulletPlain.split(/\s+/).filter(w => !STOPWORDS.has(w.toLowerCase().replace(/[^\w+#.]/g, '')));
  if (!words.length) return 0;
  const termWords = term.split(/\s+/).length;
  let s = Math.min(10, Math.round((termWords / words.length) * 60));
  // Terms in the first third of the bullet sit on the action verb's object — the thing
  // the bullet is actually about. Trailing terms are qualifiers.
  const pos = bulletPlain.toLowerCase().indexOf(term.toLowerCase());
  if (pos >= 0 && pos < bulletPlain.length / 3) s += 6;
  else if (pos >= 0 && pos < bulletPlain.length * 2 / 3) s += 3;
  // A term whose removal leaves a grammatical, generic sentence is decoration.
  if (/^(the|a|an)?\s*\d+$/.test(term.trim())) s -= 6;
  return Math.max(0, Math.min(20, s));
}

function metricForce(term) {
  if (!isNumeric(term)) return 0;
  // A bare one- or two-digit count carries no force on its own: "**5** filter dimensions"
  // is the same claim unbolded. This is the single biggest source of bold noise in the
  // corpus (**5** x30, **4** x25, **3** x17), so it short-circuits before any bonus.
  if (/^\d{1,2}$/.test(term.trim())) return 3;
  let s = 12;                                          // any real quantity clears the floor
  if (/→/.test(term))                       s += 18;   // before/after delta, strongest form
  if (/%|pp\b/.test(term))                  s += 14;
  if (/[KMB]\b|,\d{3}/.test(term))          s += 12;   // 45M, 1,000+, 70K
  if (/[a-zA-Z]{2,}/.test(term))            s += 8;    // 3-day, 60+ FPS, 80→27 min, 2-person
  if (/[–-]/.test(term) && /\d[–-]\d/.test(term.replace(/\s/g, ''))) s += 6;  // 8–10 range
  if (/\+/.test(term))                      s += 4;    // 50+, 200+
  return Math.min(30, s);
}

function scoreTerm(term, bulletPlain, opts = {}) {
  const parts = {
    distinct: distinctiveness(term),
    rare:     rarity(term, opts.dir),
    load:     bulletLoad(term, bulletPlain),
    metric:   metricForce(term),
  };
  // A numeric span has no product identity to speak of, so its distinctiveness channel
  // would score it as an unknown proper noun. Metric force replaces it instead of stacking.
  if (isNumeric(term)) parts.distinct = 0;
  const score = parts.distinct + parts.rare + parts.load + parts.metric;
  return { score, parts };
}

function formatParts(p) {
  return `D${p.distinct} R${p.rare} L${p.load} M${p.metric}`;
}

module.exports = { scoreTerm, formatParts, BOLD_MIN, MAX_PER_BULLET };

// CLI: node bold_score.js [Domain]  — rank every bolded span weakest-first
if (require.main === module) {
  const dom = process.argv[2];
  const files = dom
    ? [`Gogate_Akash_${dom}.md`]
    : fs.readdirSync(__dirname).filter(f => /^Gogate_Akash_.*\.md$/.test(f) && !/Master_Vault/.test(f));
  const agg = new Map();
  for (const f of files) {
    let inTech = false;
    for (const raw of fs.readFileSync(path.join(__dirname, f), 'utf8').split('\n')) {
      const line = raw.trim();
      if (line.startsWith('## ')) { inTech = line.slice(3).trim() === 'TECHNOLOGIES'; continue; }
      if (inTech || !line.startsWith('- ')) continue;
      const plain = line.slice(2).replace(/\*\*/g, '').trim();
      for (const m of line.matchAll(/\*\*([^*]+)\*\*/g)) {
        const { score, parts } = scoreTerm(m[1], plain);
        const k = m[1];
        if (!agg.has(k)) agg.set(k, { score, parts, n: 0 });
        agg.get(k).n++;
      }
    }
  }
  const rows = [...agg.entries()].sort((a, b) => a[1].score - b[1].score);
  for (const [t, r] of rows) {
    const verdict = r.score < BOLD_MIN ? 'STRIP' : '  ok ';
    console.log(`${String(r.score).padStart(3)} [${formatParts(r.parts)}]  x${String(r.n).padStart(2)}  ${verdict}  ${t}`);
  }
  console.log(`\nn=${rows.length}  below BOLD_MIN=${rows.filter(([, r]) => r.score < BOLD_MIN).length}`);
}
