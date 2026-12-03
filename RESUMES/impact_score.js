#!/usr/bin/env node
'use strict';
// impact_score.js — graded per-bullet impact scoring (replaces the binary "no metric" check)
//
// A bare digit is a poor proxy for impact. "Maintained 3-day turnaround" has a number and
// little force; "outperforming ReAct across 5,000+ tasks" carries force through comparison
// and scope. This scores five independent impact channels and sums them, so bullets become
// rankable against each other instead of pass/fail.
//
//   A Quantification (0-30)  numbers, deltas, percentages, magnitude
//   B Outcome        (0-25)  states an effect, not just an activity
//   C Specificity    (0-20)  named technologies and technical vocabulary
//   D Scope          (0-10)  breadth of who/what it touched
//   E Deliverable    (0-15)  a concrete artifact was produced, and whether it generalizes
//
// Usage: const { scoreBullet, LOW_IMPACT } = require('./impact_score');

const fs   = require('fs');
const path = require('path');

const LOW_IMPACT = 25;   // below this, the bullet is the weakest tier in the corpus

// Technical vocabulary that is not a product name and so never appears in a
// TECHNOLOGIES row, but still marks the bullet as specific rather than generic.
const CONCEPT_LEXICON = [
  'hyperparameter', 'architecture', 'model selection', 'memory layout', 'spatial hashing',
  'gpu instancing', 'dataloader', 'stratified', 'k-fold', 'cross-validation', 'f1',
  'dead-letter', 'backward compatibility', 'memoized', 'dynamic programming', 'schema',
  'consumer', 'endpoint', 'adapter', 'regression benchmark', 'self-improvement',
  'evolution', 'phenotype', 'agentic', 'validity classification', 'convergence',
  'reproducible', 'benchmarking', 'inference', 'quantization', 'embedding',
  'sub-meter', 'positioning', 'wayfinding', 'round-trip', 'stateless', 'session state',
  'collision', 'ecs', 'soa', 'sla', 'ci/cd', 'p<0.05', 'natural language',
];

// Built once from the TECHNOLOGIES rows of every domain resume, so the lexicon
// tracks the corpus instead of drifting from a hand-maintained copy.
let _techLexicon = null;
function techLexicon(dir) {
  if (_techLexicon) return _techLexicon;
  const terms = new Set(CONCEPT_LEXICON);
  const base = dir || __dirname;
  for (const f of fs.readdirSync(base)) {
    if (!/^Gogate_Akash_.*\.md$/.test(f) || /Master_Vault/.test(f)) continue;
    const md = fs.readFileSync(path.join(base, f), 'utf8');
    let inTech = false;
    for (const raw of md.split('\n')) {
      const line = raw.trim();
      if (line.startsWith('## ')) { inTech = line.slice(3).trim() === 'TECHNOLOGIES'; continue; }
      if (!inTech) continue;
      const m = line.match(/^\*\*[^*]+:\*\*\s*(.+)/);
      if (m) m[1].split(',').forEach(t => { const v = t.trim().toLowerCase(); if (v) terms.add(v); });
    }
  }
  _techLexicon = [...terms].sort((a, b) => b.length - a.length);
  return _techLexicon;
}

const OUTCOME_VERB_RE = /^(reduced|cut|eliminated|increased|improved|achieved|won|scaled|expanded|advanced|raised|accelerated|saved|drove|outperformed)\b/i;
const RESULT_MARKER_RE = /\b(cutting|reducing|yielding|advancing|outperforming|eliminating|saving|raising|enabling|removing|w\/|without|at full)\b/i;
const COMPARATIVE_RE   = /\b(outperforming|outperformed|versus|vs\.?|baseline|chosen from|by f1|p<|beating|over ReAct)\b/i;
const MAGNITUDE_RE     = /\b(thousands|millions|billions)\b/i;
const BUILD_VERB_RE    = /^(built|deployed|engineered|designed|implemented|architected|founded|created|developed|trained|wrote|established|launched|directed|led)\b/i;
const ARTIFACT_RE      = /\b(framework|pipeline|layer|api|service|handler|schema|benchmark|plugin|graph|loop|simulation|system|adapter|endpoint|microservice|business|platform|generator|interface|suite|tests?|jobs?|team)\b/i;
const GENERALIZES_RE   = /\b(for new|across|per |without|backward compatibility|reusable|any )/i;

const SCOPE_NOUN_RE = new RegExp(
  '\\b(clients?|users?|engineers?|teams?|athletes?|tournaments?|sources?|components?|providers?|' +
  'architectures?|classifiers?|papers?|tasks?|agents?|entries|rackets?|species|sections?|dimensions?|' +
  'tails?|airbases?|cohorts?|juniors?|nodes?|edges?|events?|datasets?|cases?|runs?|matches?|classes?)\\b',
  'gi');

function scoreBullet(rawBullet, opts = {}) {
  const bold  = [...rawBullet.matchAll(/\*\*([^*]+)\*\*/g)].map(m => m[1]);
  const plain = rawBullet.replace(/\*\*/g, '').trim();
  const lower = plain.toLowerCase();
  const parts = {};

  // A — Quantification
  let a = 0;
  if (plain.includes('→'))                a += 18;              // before/after delta, strongest form
  if (/\d\s*(%|pp\b)/.test(plain))        a += 10;
  if (/\d+\s*[–-]\s*\d+/.test(plain))     a += 4;               // stated range
  if (MAGNITUDE_RE.test(plain))           a += 6;
  // Counted on plain text, never on bold spans. Bolding is a presentation decision owned
  // by bold_score.js; reading it here would make a cosmetic un-bold look like lost impact.
  const nums = plain.match(/[~<>]?\b\d[\d,]*(?:\.\d+)?\+?/g) || [];
  const rich = nums.filter(t => /[,.KMB+]|\d{3,}/.test(t)).length;   // 45M, 1,000+, 5,000+
  a += Math.min(18, rich * 6);
  a += Math.min(9,  nums.length * 3);
  parts.quant = Math.min(30, a);

  // B — Outcome: does it state an effect, or only an activity?
  let b = 0;
  if (OUTCOME_VERB_RE.test(plain))  b += 16;
  if (RESULT_MARKER_RE.test(plain)) b += 12;
  if (COMPARATIVE_RE.test(plain))   b += 8;
  parts.outcome = Math.min(25, b);

  // C — Specificity: distinct named technologies + technical concepts
  const lex   = techLexicon(opts.dir);
  const terms = new Set(bold.filter(x => !/^\W*\d/.test(x)).map(x => x.toLowerCase()));
  for (const t of lex) if (t.length > 2 && lower.includes(t)) terms.add(t);
  parts.specificity = Math.min(20, terms.size * 4);

  // D — Scope
  const scope = new Set((plain.match(SCOPE_NOUN_RE) || []).map(s => s.toLowerCase().replace(/s$/, '')));
  parts.scope = Math.min(10, scope.size * 5);

  // E — Deliverable: a concrete artifact, and whether it generalizes past one use
  let e = 0;
  if (BUILD_VERB_RE.test(plain) && ARTIFACT_RE.test(plain)) e += 10;
  if (e && GENERALIZES_RE.test(plain))                      e += 5;
  parts.deliverable = Math.min(15, e);

  const score = parts.quant + parts.outcome + parts.specificity + parts.scope + parts.deliverable;
  return { score, parts };
}

function formatParts(p) {
  return `Q${p.quant} O${p.outcome} S${p.specificity} C${p.scope} D${p.deliverable}`;
}

module.exports = { scoreBullet, formatParts, LOW_IMPACT };

// CLI: node impact_score.js <Domain>  — rank that domain's bullets weakest-first
if (require.main === module) {
  const domain = process.argv[2];
  if (!domain) { console.error('usage: node impact_score.js <Domain>'); process.exit(1); }
  const md = fs.readFileSync(path.join(__dirname, `Gogate_Akash_${domain}.md`), 'utf8');
  const rows = md.split('\n')
    .map((l, i) => ({ l: l.trim(), n: i + 1 }))
    .filter(r => r.l.startsWith('- '))
    .map(r => { const s = scoreBullet(r.l.slice(2)); return { ...r, ...s }; })
    .sort((x, y) => x.score - y.score);
  const mean = rows.reduce((s, r) => s + r.score, 0) / rows.length;
  for (const r of rows)
    console.log(`${String(r.score).padStart(3)}  [${formatParts(r.parts)}]  ${r.l.slice(2, 80)}`);
  console.log(`\nmean=${mean.toFixed(1)}  n=${rows.length}  below-${LOW_IMPACT}=${rows.filter(r => r.score < LOW_IMPACT).length}`);
}
