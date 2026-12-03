#!/usr/bin/env node
/**
 * generate_jd_application.js — single-command orchestrator for real JD inputs.
 *
 * Usage:
 *   node RESUMES/generate_jd_application.js \
 *     --jd-file /path/to/jd.txt  (OR --jd "inline JD text") \
 *     --company "Stripe" \
 *     --role "Software Engineer Intern" \
 *     [--ats]     (run JD keyword ATS score on output PDF)
 *     [--eval]    (run holistic evaluator via Ollama — async, non-blocking)
 *     [--force]   (skip ATS pre-check, always generate)
 *
 * Outputs:
 *   Resume PDF → RESUMES/outputs/jd/<slot>.pdf (rotation, see ROSTER.md)
 */

'use strict';

const path = require('path');
const fs   = require('fs');
const { execSync, spawnSync, spawn } = require('child_process');
const os   = require('os');

// ── CLI args ───────────────────────────────────────────────────────────────
const argv = process.argv.slice(2);
const get  = flag => { const i = argv.indexOf(flag); return i !== -1 ? argv[i + 1] : null; };

const jdFile  = get('--jd-file');
const jdInline = get('--jd');
const company  = get('--company');
const role     = get('--role');
const runAts   = true;
const runEval  = argv.includes('--eval');
const force    = argv.includes('--force');

if ((!jdFile && !jdInline) || !company || !role) {
  console.error([
    '',
    'Usage: node RESUMES/generate_jd_application.js \\',
    '  --jd-file /path/to/jd.txt  (or --jd "inline text") \\',
    '  --company "Company Name" \\',
    '  --role "Role Title" \\',
    '  [--ats]    run JD keyword ATS score on output PDF',
    '  [--eval]   run holistic evaluator only via Ollama (async, prints when ready)',
    '  [--force]  skip pre-check, always generate',
    '',
  ].join('\n'));
  process.exit(1);
}

const jdText = jdFile ? fs.readFileSync(jdFile, 'utf8') : jdInline;

// ── Paths ──────────────────────────────────────────────────────────────────
const RESUMES_DIR  = __dirname;
const OUTPUTS_DIR  = path.join(RESUMES_DIR, 'outputs');
const TEMP_TEX     = path.join(OUTPUTS_DIR, '_jd_app_temp.tex');
const HIRING_AGENT = path.join(RESUMES_DIR, 'hiring-agent');

// ── ATS pre-check ─────────────────────────────────────────────────────────
const STOP_WORDS = new Set([
  'about','above','across','after','also','ambiguity','and','are','at',
  'been','before','between','both','build','built','but','by','can',
  'collaborate','comfort','company','contribute','core','data','design',
  'develop','each','engineer','engineering','experience','familiarity',
  'fast','for','from','have','intern','into','iteration','java','like',
  'looking','more','not','or','other','our','pipelines','prefer',
  'product','projects','requirements','responsibilities','role',
  'scale','seeking','similar','software','some','stack','startup','strong',
  'such','systems','team','that','the','their','then','there','this',
  'through','they','using','well','when','where','which','will','with',
  'work','your',
]);

function extractKeywords(text) {
  return [...new Set(
    text.toLowerCase()
      .replace(/[^a-z0-9\s#.+]/g, ' ')
      .split(/\s+/)
      .filter(w => w.length >= 4 && !STOP_WORDS.has(w))
  )];
}

function findBestExistingMatch(threshold) {
  const keywords = extractKeywords(jdText);
  if (keywords.length < 8) return null;

  const jdDir     = path.join(OUTPUTS_DIR, 'jd');
  const pdfs = [];

  const addDir = (dir, prefix) => {
    if (!fs.existsSync(dir)) return;
    fs.readdirSync(dir)
      .filter(f => f.endsWith('.pdf') && !f.startsWith('_'))
      .forEach(f => pdfs.push({ absPath: path.join(dir, f), label: prefix + f }));
  };
  addDir(OUTPUTS_DIR, '');
  addDir(jdDir, 'jd/');

  if (pdfs.length === 0) return null;

  console.log(`  Checking ${pdfs.length} existing resumes against JD keywords...`);

  const pyScript = [
    'import pymupdf, sys, json',
    'paths = sys.argv[1].split("\\n")',
    'kws   = sys.argv[2].lower().split("\\t")',
    'out   = {}',
    'for p in paths:',
    '    try:',
    '        doc  = pymupdf.open(p)',
    '        text = " ".join(page.get_text() for page in doc).lower()',
    '        hits = sum(1 for kw in kws if kw in text)',
    '        out[p] = round(hits / len(kws) * 100) if kws else 0',
    '    except:',
    '        out[p] = 0',
    'print(json.dumps(out))',
  ].join('\n');

  try {
    const res = spawnSync('python3', [
      '-c', pyScript,
      pdfs.map(p => p.absPath).join('\n'),
      keywords.join('\t'),
    ], { encoding: 'utf8', timeout: 30000 });

    if (res.status !== 0 || !res.stdout.trim()) return null;

    const scores = JSON.parse(res.stdout);
    const ranked = pdfs
      .map(p => ({ ...p, score: scores[p.absPath] || 0 }))
      .sort((a, b) => b.score - a.score);

    return ranked[0].score >= threshold ? ranked[0] : null;
  } catch (_) {
    return null;
  }
}

// ── Domain-PDF pre-check via jd_ats.py (accurate, weighted scorer) ────────
function findBestDomainMatch(threshold, jdFilePath) {
  const scorer = path.join(HIRING_AGENT, 'jd_ats.py');
  if (!fs.existsSync(scorer)) return null;

  const domainPdfs = fs.existsSync(OUTPUTS_DIR)
    ? fs.readdirSync(OUTPUTS_DIR)
        .filter(f => f.endsWith('.pdf') && !f.startsWith('_'))
        .map(f => ({ absPath: path.join(OUTPUTS_DIR, f), label: f }))
    : [];

  if (domainPdfs.length === 0) return null;

  console.log(`  Checking ${domainPdfs.length} domain resumes via jd_ats.py...`);

  let best = null;
  for (const pdf of domainPdfs) {
    const res = spawnSync('python3', [scorer, pdf.absPath, '--jd-file', jdFilePath],
      { encoding: 'utf8', timeout: 30000, cwd: HIRING_AGENT });
    const m = res.stdout && res.stdout.match(/Weighted Score\s*:\s*([\d.]+)/);
    if (!m) continue;
    const score = parseFloat(m[1]);
    if (!best || score > best.score) best = { ...pdf, score };
  }

  return best && best.score >= threshold ? best : null;
}

// ── Holistic resume evaluator (hiring-agent score.py via Ollama) — async ──
function runHiringAgentEval(pdfPath) {
  const scorer = path.join(HIRING_AGENT, 'score.py');
  const venv   = path.join(HIRING_AGENT, '.venv', 'bin', 'python3');
  const python = fs.existsSync(venv) ? venv : 'python3';
  if (!fs.existsSync(scorer)) {
    console.log('  (score.py not found, skipping --eval)');
    return;
  }
  console.log('\n[EVAL] Holistic eval running in background (Ollama/gemma3:4b)...');
  console.log('       Score will print to terminal when ready (~2-4 min)\n');
  const child = spawn(python, [scorer, pdfPath], {
    cwd: HIRING_AGENT,
    stdio: 'inherit',
    detached: true,
  });
  child.unref();
}
// ── JD-specific ATS score (post-compile, --ats flag) ─────────────────────
function runJdAts(pdfPath, jdPath) {
  const scorer = path.join(HIRING_AGENT, 'jd_ats.py');
  if (!fs.existsSync(scorer)) {
    console.log('  (jd_ats.py not found, skipping --ats)');
    return;
  }
  console.log('\n[ATS] Scoring resume against JD keywords...');
  const res = spawnSync('python3', [
    scorer,
    pdfPath,
    '--jd-file', jdPath,
  ], { encoding: 'utf8', timeout: 60000, cwd: HIRING_AGENT });

  if (res.stdout) console.log(res.stdout.trim());
  if (res.stderr) console.error(res.stderr.trim());
}

// ── Detect output PDF from ROSTER.md after slot commit ────────────────────
function getLastSlotPdf() {
  const rosterPath = path.join(OUTPUTS_DIR, 'jd', 'ROSTER.md');
  if (!fs.existsSync(rosterPath)) return null;
  const roster = fs.readFileSync(rosterPath, 'utf8');
  const match = roster.match(/`([^`]+\.pdf)`[^|]*\| [^|]+ \| [^|]+ \| [^|]+ \|\s*◀/);
  if (match) return path.join(OUTPUTS_DIR, 'jd', match[1]);
  return null;
}

// ── Post-compile fill + orphan check ──────────────────────────────────────
function checkFillAndOrphans(pdfPath) {
  try {
    const xml = require('child_process').execSync(
      `pdftotext -bbox "${pdfPath}" -`, { encoding: 'utf8', timeout: 15000 }
    );
    const pageMatch = xml.match(/<page[^>]*width="([^"]+)" height="([^"]+)"[^>]*>([\s\S]*?)<\/page>/);
    if (!pageMatch) return;
    const ph = parseFloat(pageMatch[2]);
    const wordMatches = [...pageMatch[3].matchAll(/<word xMin="([^"]+)" yMin="([^"]+)" xMax="([^"]+)" yMax="([^"]+)">([^<]+)<\/word>/g)];
    if (!wordMatches.length) return;

    // Build lines by grouping words within 3pt yMin
    const lines = [];
    for (const [, x1, y1, x2, y2, word] of wordMatches) {
      const yf = parseFloat(y1), xmx = parseFloat(x2), ymx = parseFloat(y2);
      const existing = lines.find(l => Math.abs(l.yMin - yf) < 3);
      if (existing) { existing.words.push(word); existing.xMax = Math.max(existing.xMax, xmx); existing.yMax = Math.max(existing.yMax, ymx); }
      else lines.push({ yMin: yf, xMax: xmx, yMax: ymx, words: [word] });
    }
    lines.sort((a, b) => a.yMin - b.yMin);

    const yMax = Math.max(...lines.map(l => l.yMax));
    const margin = ph - yMax;
    const fillOk = yMax >= 775 && yMax <= 782;
    console.log(`
── PDF Fill Check ──────────────────────────────────`);
    console.log(`  yMax: ${yMax.toFixed(1)}pt  |  bottom margin: ${margin.toFixed(1)}pt  |  ${fillOk ? '✓ in target (775–782pt)' : '⚠ OUT OF TARGET — aim for 775–782pt'}`);

    // Detect orphan bullet lines: ≤7 words, xMax<380, preceded by full-width line >450
    const SKIP_TEXTS = new Set(['Akash Gogate','Education','Relevant Coursework','Technical Skills','Experience','Projects','Leadership / Extracurricular']);
    const orphans = [];
    for (let j = 1; j < lines.length; j++) {
      const line = lines[j];
      const text = line.words.join(' ');
      if (SKIP_TEXTS.has(text.trim())) continue;
      if (text.trim().startsWith('•')) continue;
      const prev = lines[j-1].words.join(' ');
      // Skip title lines that follow org/date headers (prev line contains a 4-digit year)
      if (/20\d{2}/.test(prev) && !text.trim().startsWith('•')) continue;
      if (line.words.length <= 7 && line.xMax < 380 && lines[j-1].xMax > 450) {
        if (!SKIP_TEXTS.has(prev.trim())) orphans.push(`    (${line.words.length}w) "${text}"`);
      }
    }
    if (orphans.length) {
      console.log(`  ⚠  Orphan lines detected (last-line <8 words — fix in source .md):`);
      orphans.forEach(o => console.log(o));
    } else {
      console.log(`  ✓  No orphan lines.`);
    }
    console.log(`────────────────────────────────────────────────────
`);
  } catch (_) { /* pdftotext not available — skip */ }
}

// ── Main
(async () => {
  console.log(`\nJD resume pipeline: ${company} — ${role}`);
  const _pStart = Date.now();
  const _ps = t => ((Date.now() - t) / 1000).toFixed(1) + 's';

  // Write JD to temp file early so pre-check scorers can reference it
  fs.mkdirSync(OUTPUTS_DIR, { recursive: true });
  const jdTmp = path.join(OUTPUTS_DIR, '_jd_app_input.txt');
  fs.writeFileSync(jdTmp, jdText, 'utf8');

  // Pre-check 1: domain PDFs via jd_ats.py (weighted, accurate scorer)
  if (!force) {
    const domainMatch = findBestDomainMatch(90, jdTmp);
    if (domainMatch) {
      console.log(`\n✓  Domain resume scores ${domainMatch.score.toFixed(1)}/100 on JD ATS:`);
      console.log(`   ${domainMatch.label}`);
      console.log('\nRecommendation: Use this resume — no generation needed.');
      console.log('To generate a tailored one anyway: re-run with --force.\n');
      if (fs.existsSync(jdTmp)) fs.unlinkSync(jdTmp);
      process.exit(0);
    }
  }

  // Pre-check 2: all existing JD + domain PDFs via JS keyword counter
  if (!force) {
    const match = findBestExistingMatch(90);
    if (match) {
      console.log(`\n✓  Existing resume already covers ${match.score}% of JD keywords:`);
      console.log(`   ${match.label}`);
      console.log('\nRecommendation: Use this resume for the application.');
      console.log('To generate a new one anyway: re-run with --force.\n');
      if (fs.existsSync(jdTmp)) fs.unlinkSync(jdTmp);
      process.exit(0);
    }
  }

  try {
    // Step 1: Generate the tailored resume. LaTeX-direct is the only path.
    const _t1 = Date.now();
    console.log('\n[1/2] Generating tailored resume LaTeX...');
    execSync(
      `node "${path.join(RESUMES_DIR, 'generate_jd_md.js')}" --jd-file "${jdTmp}" --company "${company}" --role "${role}" --tex-out "${TEMP_TEX}"`,
      { stdio: 'inherit', cwd: RESUMES_DIR }
    );

    // Step 2: Compile PDF via slot rotation
    console.log('[1/2] → ' + _ps(_t1));
    const _t2 = Date.now();
    console.log('[2/2] Compiling PDF...');
    execSync(
      `node "${path.join(RESUMES_DIR, 'generate_jd_resume.js')}" --tex "${TEMP_TEX}" --company "${company}" --role "${role}"`,
      { stdio: 'inherit', cwd: RESUMES_DIR }
    );

    console.log('[2/2] → ' + _ps(_t2));

    // Optional scoring — runs before cleanup so jdTmp still exists
    const scorePdf = getLastSlotPdf();
    if (scorePdf && fs.existsSync(scorePdf)) {
      runJdAts(scorePdf, jdTmp);
      if (runEval) runHiringAgentEval(scorePdf);
    } else if (runAts || runEval) {
      console.log('  (could not locate output PDF for scoring)');
    }

    // Fill + orphan check (always runs)
    if (scorePdf && fs.existsSync(scorePdf)) checkFillAndOrphans(scorePdf);

    // Clean up temp files. The generated .tex is kept deliberately: it is the
    // hand-editable source for a recompile, and regenerating it costs an API run.
    if (fs.existsSync(jdTmp)) fs.unlinkSync(jdTmp);
    if (fs.existsSync(TEMP_TEX)) {
      console.log(`   LaTeX source kept at ${path.relative(process.cwd(), TEMP_TEX)}`);
    }

    console.log(`\n✓  Done in ${_ps(_pStart)}. See RESUMES/outputs/jd/ROSTER.md for filename.\n`);

  } catch (err) {
    if (fs.existsSync(jdTmp)) fs.unlinkSync(jdTmp);
    console.error('\nError:', err.message);
    process.exit(1);
  }
})();
