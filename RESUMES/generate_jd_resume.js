#!/usr/bin/env node
// Usage: node generate_jd_resume.js --tex <path.tex> --company "Stripe" --role "SWE Intern"
//
// Compiles the given resume .tex to PDF, saves it to RESUMES/outputs/jd/ using
// the next rotating filename, and updates ROSTER.md.
//
// The .tex is already the finished document, validated by latex_contract.js at
// generation time, so generate_latex.js is not involved.

const path   = require('path');
const fs     = require('fs');
const { execSync } = require('child_process');

const { claimSlot, commit } = require('./jd_resume_manager');

const TECTONIC  = '/opt/homebrew/bin/tectonic';

const args   = process.argv.slice(2);
const get    = flag => { const i = args.indexOf(flag); return i !== -1 ? args[i + 1] : null; };

const texArg = get('--tex');
const company = get('--company') || '(unspecified)';
const role    = get('--role')    || '(unspecified)';

if (!texArg) {
  console.error([
    'Usage: node generate_jd_resume.js \\',
    '  --tex <path/to/resume.tex> \\',
    '  --company "Company Name" \\',
    '  --role "Role Title"',
  ].join('\n'));
  process.exit(1);
}

const srcPath = path.resolve(texArg);
if (!fs.existsSync(srcPath)) {
  console.error(`File not found: ${srcPath}`);
  process.exit(1);
}

const { outputPath, slotIndex, slotName } = claimSlot();

// Compile .tex → temp PDF in standard outputs/
console.log(`\nGenerating JD resume: slot ${slotIndex + 1} → "${slotName}"`);
console.log(`  Company: ${company} | Role: ${role}\n`);

{
  const { validateTex, trimLastEntry } = require('./latex_contract');
  const outDir = path.join(__dirname, 'outputs');
  const pdfTmp = path.join(outDir, `${path.basename(srcPath, '.tex')}.pdf`);

  const { errors, warnings } = validateTex(fs.readFileSync(srcPath, 'utf8'), null, path.basename(srcPath));
  warnings.forEach(w => console.warn(`  \u26a0  ${w}`));
  if (errors.length) { errors.forEach(e => console.error(`  \u2717  ${e}`)); process.exit(1); }

  const compile = () => {
    execSync(`"${TECTONIC}" "${srcPath}" --outdir "${outDir}"`, { stdio: 'pipe', timeout: 120000 });
    const out = execSync(
      `python3 -c "import fitz,sys; print(len(fitz.open(sys.argv[1])))" ${JSON.stringify(pdfTmp)}`,
      { encoding: 'utf8', timeout: 15000 }
    );
    // fitz prints a deprecation warning line to stdout ahead of the count
    // (not to stderr), so parseInt on the raw trimmed string returns NaN —
    // pull the last line instead, which is always the bare integer.
    const lastLine = out.trim().split('\n').pop();
    return parseInt(lastLine, 10);
  };

  process.stdout.write(`  Compiling ${path.basename(srcPath, '.tex')}... `);
  let pages = compile();
  console.log('\u2713');

  // Auto page-fit. Projects is trimmed before Leadership — user rule
  // (2026-11-04): keep all Leadership entries when there's room, cut Leadership
  // only if trimming Projects alone doesn't make it fit. Experience is never
  // trimmed. Each drop is reported so a silent truncation cannot pass for a
  // resume that simply fit.
  const dropped = [];
  for (let pass = 0; pages > 1 && pass < 6; pass++) {
    let step = trimLastEntry(fs.readFileSync(srcPath, 'utf8'), 'Projects');
    if (!step.dropped) step = trimLastEntry(fs.readFileSync(srcPath, 'utf8'), 'Leadership');
    if (!step.dropped) break;
    fs.writeFileSync(srcPath, step.tex, 'utf8');
    dropped.push(step.dropped);
    process.stdout.write(`  Page ${pages} \u2192 dropping "${step.dropped}", recompiling... `);
    pages = compile();
    console.log('\u2713');
  }

  if (dropped.length) {
    console.log(`  Trimmed to fit one page \u2014 removed: ${dropped.join(', ')}`);
  }
  if (pages > 1) {
    console.warn(`  ⚠  Still ${pages} pages with nothing safe left to cut. Shorten Experience bullets by hand.`);
  }
}

// Move from outputs/<name>.pdf → outputs/jd/<slotName>.pdf
const baseName   = path.basename(srcPath, '.tex');
const sourcePdf  = path.join(__dirname, 'outputs', `${baseName}.pdf`);

if (!fs.existsSync(sourcePdf)) {
  console.error(`\nConversion failed — ${sourcePdf} not found.`);
  process.exit(1);
}

fs.copyFileSync(sourcePdf, outputPath);
fs.unlinkSync(sourcePdf);

// Overflow height is measured, not assumed. The old fixed "trim ~245px" hint did
// not change as content was cut, so it gave no signal about whether a trim worked.
try {
  const probe = [
    'import fitz, json, sys',
    'doc = fitz.open(sys.argv[1])',
    'n = len(doc)',
    'spill = 0.0',
    'blocks = []',
    'if n > 1:',
    '    for p in doc[1:]:',
    '        for b in p.get_text("blocks"):',
    '            spill = max(spill, b[3])',
    '            blocks.append(b[4].strip().split("\\n")[0][:60])',
    'print(json.dumps({"pages": n, "spill": round(spill), "blocks": blocks[:6]}))',
  ].join('\n');
  // Piped to stdin, not passed via -c: JSON.stringify turns the newlines into
  // literal \n two-character sequences, which python parses as line continuations.
  const out  = execSync(`python3 - ${JSON.stringify(outputPath)}`,
    { encoding: 'utf8', timeout: 15000, input: probe });
  const info = JSON.parse(out.trim());
  if (info.pages > 1) {
    console.warn(`\n⚠  Overflow: PDF is ${info.pages} pages. ~${info.spill}px of content sits past page 1:`);
    info.blocks.forEach(b => console.warn(`     · ${b}`));
    console.warn(`   Cut roughly that height, then: node generate_jd_resume.js --tex <trimmed.tex> --company "${company}" --role "${role}"\n`);
  }
} catch (_) {}

commit({ slotIndex, company, role });

console.log(`\n✓  Saved → outputs/jd/${slotName}.pdf`);
console.log(`   ROSTER.md updated.\n`);
