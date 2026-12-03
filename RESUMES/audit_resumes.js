#!/usr/bin/env node
'use strict';
// RESUMES/audit_resumes.js — deterministic resume quality checks
// Usage: node audit_resumes.js [SWE_General|--all]  (default: all 7 domains)

const fs   = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const { scoreBullet, formatParts, LOW_IMPACT } = require('./impact_score');

const DIR = __dirname;
const ALL_DOMAINS = [
  'SWE_General', 'AIML_Engineering', 'AIML_HealthTech',
  'DataScience', 'FinTech', 'HealthTech_Industry', 'CompBio_Industry', 'LLM_Agents',
  'Infrastructure', 'FullStack',
  'Jump',
  'CompBio_Research', 'HealthTech', 'General',
];

// ── Metrics ──────────────────────────────────────────────────────────────────
// Cap raised 116 → 120 on 2026-08-30 against rendered measurements: eff 119.3
// clears the 583.0pt right margin by 7pt, eff 121.5 wraps. Character count is
// only a proxy — digits, capitals and bold run wider than the lowercase-heavy
// average, so the physical limit drifts ~5% with content. 120 is the most
// aggressive value the measurements support; do not raise it without new ones.
function effWidth(text) {
  const boldChars = [...text.matchAll(/\*\*([^*]+)\*\*/g)].reduce((s, m) => s + m[1].length, 0);
  const arrows    = (text.match(/→/g) || []).length;
  const plain     = text.replace(/\*\*/g, '');
  return { eff: plain.length + boldChars * 0.25 + arrows * 2, plain: plain.length, boldChars, arrows };
}

// ── Parser ───────────────────────────────────────────────────────────────────
function parse(content) {
  const entries = [];    // {section, header, bullets[]}
  const courses = [];
  const techItems = [];
  const techRows = [];    // {category, items, len}
  let section = null, entry = null, inTech = false;

  for (const raw of content.split('\n')) {
    const line = raw.trimEnd();

    if (line.startsWith('## ')) {
      section = line.slice(3).trim();
      entry = null;
      inTech = section === 'TECHNOLOGIES';
      continue;
    }

    // Entry headers
    if (line.startsWith('### ')) {
      entry = { section, header: line.slice(4).trim(), bullets: [] };
      entries.push(entry);
      continue;
    }

    // Project headers (bold-name format)
    if (section === 'TECHNICAL PROJECTS' && line.startsWith('**') && line.includes('—')) {
      entry = { section, header: line.trim(), bullets: [] };
      entries.push(entry);
      continue;
    }

    // Bullets
    if (line.startsWith('- ') && entry) {
      entry.bullets.push(line.slice(2));
      continue;
    }

    // Coursework line
    if (line.startsWith('Coursework:')) {
      line.replace('Coursework:', '').split(',').forEach(c => courses.push(c.trim()));
      continue;
    }

    // Tech items — format is **Category:** items (colon inside bold markers)
    if (inTech && line.match(/^\*\*[^*]+:\*\*/)) {
      const m = line.match(/^\*\*([^*]+):\*\*\s*(.+)/);
      if (m) {
        techRows.push({ category: m[1].trim(), items: m[2].trim(), len: m[2].trim().length });
        m[2].split(',').forEach(t => techItems.push(t.trim()));
      }
    }
  }

  return { entries, courses, techItems, techRows };
}

// §16 academic domains: bullets run 28-45 words over 2 lines by design.
const ACADEMIC_DOMAINS = new Set(['CompBio_Research', 'HealthTech']);

// ── Checks ───────────────────────────────────────────────────────────────────
function check(domain, content) {
  const issues = [];
  const { entries, courses, techItems, techRows } = parse(content);

  // 1. Bullet eff metric
  // §16 splits by domain: tech domains trim to 1 line, academic domains expand to a
  // deliberate 2-line bullet whose second line is >=50% full. Flagging those as WRAP
  // reports the spec's own preferred form as an error, so they get a 2-line ceiling.
  const twoLine = ACADEMIC_DOMAINS.has(domain);
  const wrapCap = twoLine ? 240 : 120;
  for (const e of entries) {
    for (const b of e.bullets) {
      const { eff } = effWidth(b);
      if (eff > wrapCap)
        issues.push({ sev: 'ERR', rule: 'WRAP',      msg: `eff=${eff.toFixed(1)}>${wrapCap} | ${e.header.substring(0,40)}: "${b.substring(0,55)}..."` });
      else if (twoLine && eff > 120 && eff < 180)
        issues.push({ sev: 'WARN', rule: 'STUB',     msg: `eff=${eff.toFixed(1)} wraps to a <50%-full line 2 (§16) | ${e.header.substring(0,40)}: "${b.substring(0,55)}..."` });
      else if (eff < 105)
        issues.push({ sev: 'WARN', rule: 'SHORT',    msg: `eff=${eff.toFixed(1)}<105 | ${e.header.substring(0,40)}: "${b.substring(0,55)}..."` });
    }
  }

  // 1b. Graded impact score (replaces the old binary "no metric" check — a bare digit
  // is a weak proxy for force; comparison, scope and capability language carry it too).
  const scores = [];
  for (const e of entries) {
    for (const b of e.bullets) {
      const { score, parts } = scoreBullet(b, { dir: DIR });
      scores.push(score);
      if (score < LOW_IMPACT)
        issues.push({ sev: 'WARN', rule: 'LOW_IMPACT', msg: `${score}/100 [${formatParts(parts)}] | ${e.header.substring(0,40)}: "${b.substring(0,55)}..."` });
    }
  }
  const meanImpact = scores.length ? scores.reduce((s, v) => s + v, 0) / scores.length : 0;
  const weakest = scores.length ? Math.min(...scores) : 0;

  // 2. Orphaned singletons
  for (const e of entries) {
    if (e.bullets.length === 1)
      issues.push({ sev: 'ERR', rule: 'SINGLETON', msg: `1 bullet only: ${e.header.substring(0,60)}` });
  }

  // 3. TEL verb
  for (const e of entries) {
    for (const b of e.bullets) {
      if (/\bearned\b.*\b(tel|ideathon|zainar)\b/i.test(b))
        issues.push({ sev: 'ERR', rule: 'TEL_VERB', msg: `"Earned" should be "Won": "${b.substring(0,70)}"` });
    }
  }

  // 4. Benchmarked + LDA pattern (wraps in LaTeX)
  for (const e of entries) {
    for (const b of e.bullets) {
      if (/benchmarked.*(?:,\s*and\s+)?lda\b/i.test(b))
        issues.push({ sev: 'ERR', rule: 'BENCH_LDA', msg: `Benchmarked+LDA wraps in LaTeX: "${b.substring(0,70)}"` });
    }
  }

  // 5. Long course names (3-col multicol threshold ~35 chars)
  const COURSE_MAX = 35;
  for (const c of courses) {
    if (c.length > COURSE_MAX)
      issues.push({ sev: 'WARN', rule: 'LONG_COURSE', msg: `"${c}" (${c.length} chars) may overflow 3-col layout` });
  }

  // 6a. Long tech rows (items string > 100 chars wraps to 2+ lines in LaTeX, eating vertical space)
  const TECH_ROW_MAX = 100;
  for (const row of techRows) {
    if (row.len > TECH_ROW_MAX)
      issues.push({ sev: 'WARN', rule: 'TECH_ROW_LONG', msg: `"${row.category}" items=${row.len} chars (>${TECH_ROW_MAX}) — wraps in LaTeX, reduces page space` });
  }

  // 6. Duplicate tech skills (case+punctuation-insensitive)
  const seen = new Map();
  for (const item of techItems) {
    const key = item.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (seen.has(key))
      issues.push({ sev: 'WARN', rule: 'TECH_DUP', msg: `Duplicate tech: "${item}" == "${seen.get(key)}"` });
    else
      seen.set(key, item);
  }

  // 7. Leadership entries with no title (will render empty row gap in PDF)
  const ldEntries = entries.filter(e => e.section === 'LEADERSHIP');
  for (const e of ldEntries) {
    const parts = e.header.split(' | ');
    if (parts.length === 2) {
      // org|date only = no title → generate_latex.js now uses single-row fix
      // Flag if LOCATION_MAP doesn't catch the org (won't get valid location either)
    }
  }

  // 8. Bullet count estimate — pre-compile early warning only. The compiled PDF's
  // page count is authoritative; this just flags a likely problem before compiling.
  // Calibrated 2026-08-20 against the corpus: 24–31 bullets all compile to one page.
  const totalBullets = entries.reduce((s, e) => s + e.bullets.length, 0);
  if (totalBullets < 22)
    issues.push({ sev: 'WARN', rule: 'PAGE_FILL', msg: `${totalBullets} total bullets — may leave whitespace (target ≥22)` });
  else if (totalBullets > 32)
    issues.push({ sev: 'WARN', rule: 'PAGE_OVERFLOW', msg: `${totalBullets} total bullets — may overflow page (target ≤32)` });

  return { issues, totalBullets, meanImpact, weakest };
}

// ── Main ─────────────────────────────────────────────────────────────────────
const argv   = process.argv.slice(2);
const domains = argv.includes('--all') || argv.length === 0
  ? ALL_DOMAINS
  : argv.filter(a => !a.startsWith('--'));


// PDF geometry check.
//
// Overflow is measured, not estimated: pdfinfo reports the page count directly, so a
// line-count proxy has no reason to second-guess it. The nonempty line count is kept
// only for the sparse side, where nothing else catches a 1-page PDF with a visible gap
// at the bottom.
//
// Calibrated 2026-08-20 against the compiled corpus: all 14 domains are 1 page at
// 58–60 nonempty lines (CompBio_Research 60). The previous 50/54 band predated the
// current LaTeX template and fired on every domain.
const OUTPUTS_DIR = path.join(__dirname, 'outputs');
const PDF_SPARSE_LINES = 56;   // below this, a full page has a visible bottom gap

function pdfPath(domain) {
  const p = path.join(OUTPUTS_DIR, `Gogate_Akash_${domain}.pdf`);
  return fs.existsSync(p) ? p : null;
}

function pdfFillLines(domain) {
  const p = pdfPath(domain);
  if (!p) return null;
  try {
    const text = execSync(`pdftotext -layout "${p}" -`, { encoding: 'utf8', stdio: ['pipe','pipe','ignore'] });
    return text.split('\n').filter(l => l.trim().length > 0).length;
  } catch { return null; }
}

function pdfPages(domain) {
  const p = pdfPath(domain);
  if (!p) return null;
  try {
    const out = execSync(`pdfinfo "${p}"`, { encoding: 'utf8', stdio: ['pipe','pipe','ignore'] });
    const m = out.match(/^Pages:\s*(\d+)/m);
    return m ? Number(m[1]) : null;
  } catch { return null; }   // pdfinfo absent — fall back to the line heuristic alone
}

let totalIssues = 0;
const impactTable = [];

console.log('\n── Resume Audit ─────────────────────────────────────────────────────────\n');
for (const domain of domains) {
  const mdPath = path.join(DIR, `Gogate_Akash_${domain}.md`);
  if (!fs.existsSync(mdPath)) { console.log(`  SKIP ${domain}: file not found`); continue; }

  const content = fs.readFileSync(mdPath, 'utf8');
  const { issues, totalBullets, meanImpact, weakest } = check(domain, content);

  const errors = issues.filter(i => i.sev === 'ERR').length;
  const warns  = issues.filter(i => i.sev === 'WARN').length;
  const status = errors > 0 ? '✗' : warns > 0 ? '⚠' : '✓';

  console.log(`${status} ${domain} (${totalBullets} bullets, ${errors} err, ${warns} warn, impact mean=${meanImpact.toFixed(1)} min=${weakest})`);
  impactTable.push({ domain, mean: meanImpact, min: weakest, n: totalBullets });
  for (const issue of issues) {
    const icon = issue.sev === 'ERR' ? '  ✗' : '  ⚠';
    console.log(`${icon} [${issue.rule}] ${issue.msg}`);
  }
  // PDF geometry: page count is authoritative for overflow, line count for sparseness
  const fillLines = pdfFillLines(domain);
  const pages     = pdfPages(domain);
  if (fillLines !== null) {
    if (pages !== null && pages > 1) {
      console.log(`  ✗ [PDF_MULTIPAGE] ${pages} pages — resume must be 1 page`);
      totalIssues++;
    } else if (fillLines < PDF_SPARSE_LINES) {
      console.log(`  ⚠ [PDF_FILL] PDF fill: ${fillLines} nonempty lines (target ≥${PDF_SPARSE_LINES}) — add 1-2 bullets`);
      totalIssues++;
    } else {
      console.log(`  ✓ PDF geometry: ${pages === null ? '?' : pages} page, ${fillLines} nonempty lines`);
    }
  } else {
    console.log(`  - PDF geometry: no compiled PDF found (run generate_latex.js --all first)`);
  }
  if (issues.length > 0) console.log('');
  totalIssues += issues.length;
}

console.log('\n── Impact ranking (mean bullet score, weakest domain first) ──');
for (const r of impactTable.sort((a, b) => a.mean - b.mean))
  console.log(`  ${r.mean.toFixed(1).padStart(5)}  min=${String(r.min).padStart(3)}  n=${String(r.n).padStart(2)}  ${r.domain}`);

console.log(`\n── Summary: ${totalIssues} total issue(s) across ${domains.length} domain(s)\n`);
console.log('NOTE: Overflow is measured by pdfinfo page count (PDF_MULTIPAGE = hard error), not estimated.');
console.log('      PDF_FILL uses pdftotext nonempty lines for sparseness only: <56 = visible bottom gap.');
console.log('      Corpus baseline 2026-08-20: all 14 domains 1 page, 58–60 nonempty lines, 24–31 bullets.');
console.log('      Course overflow (LONG_COURSE) is approximate; 3-col layout varies by font.\n');
