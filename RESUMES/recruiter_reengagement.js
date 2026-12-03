#!/usr/bin/env node
/**
 * Recruiter re-engagement email + tailored resume generator.
 *
 * Usage:
 *   node RESUMES/recruiter_reengagement.js \
 *     --recruiter-name "Jane Smith" \
 *     --recruiter-title "Senior Technical Recruiter" \
 *     --company "Stripe" \
 *     --position "Software Engineer Intern" \
 *     --context "3-4 sentences from your research on the company/person" \
 *     --audience "engineer"   # optional; auto-inferred from --recruiter-title if omitted
 *
 * Outputs:
 *   Email draft  → terminal + RESUMES/outputs/recruiter_email.md (overwritten)
 *   Resume PDF   → RESUMES/outputs/jd/ (existing rotation pipeline)
 */

'use strict';

const path = require('path');
const fs   = require('fs');
const { execSync, spawnSync } = require('child_process');

// Portable across machines/forks: use $CLAUDE_BIN if set, else rely on PATH.
const CLAUDE_BIN = process.env.CLAUDE_BIN || 'claude';
const os = require('os');
const { VOICE_RULES, BANNED_VOICE_WORDS, EVALUATIVE_ADJECTIVES } = require('./voice_rules');
const { CONTACT } = require('./latex_contract');

function callClaude(prompt, model) {
  const tmp = require('path').join(require('os').tmpdir(), '_rr_prompt_' + Date.now() + '.txt');
  fs.writeFileSync(tmp, prompt, 'utf8');
  try {
    const out = execSync(
      '"' + CLAUDE_BIN + '" -p --model ' + model + ' < "' + tmp + '"',
      { encoding: 'utf8', maxBuffer: 10 * 1024 * 1024, timeout: 300000, shell: '/bin/zsh', env: { ...process.env, CLAUDE_CODE_DISABLE_HOOKS: '1' } }
    );
    // Strip Claude Code explanatory-mode insight blocks
    const lines = out.split('\n');
    const clean = [];
    let skip = false;
    for (const line of lines) {
      if (line.includes('Insight') && line.includes('─')) { skip = true; continue; }
      if (skip && line.includes('───')) { skip = false; continue; }
      if (!skip) clean.push(line);
    }
    return clean.join('\n').trim();
  } finally {
    if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
  }
}



function callOllama(prompt, model) {
  model = model || 'gemma3:4b';
  const tmp = require('path').join(require('os').tmpdir(), '_ollama_' + Date.now() + '.json');
  require('fs').writeFileSync(tmp, JSON.stringify({ model, stream: false, prompt }), 'utf8');
  try {
    const out = require('child_process').execSync(
      'curl -sf http://localhost:11434/api/generate -H "Content-Type: application/json" -d @"' + tmp + '"',
      { encoding: 'utf8', maxBuffer: 10 * 1024 * 1024, timeout: 120000 }
    );
    const parsed = JSON.parse(out);
    if (!parsed.response) throw new Error('No response from Ollama: ' + out.slice(0, 200));
    return parsed.response.trim();
  } finally {
    if (require('fs').existsSync(tmp)) require('fs').unlinkSync(tmp);
  }
}

// ── CLI args ───────────────────────────────────────────────────────────────
const argv = process.argv.slice(2);
const get  = flag => { const i = argv.indexOf(flag); return i !== -1 ? argv[i + 1] : null; };

const recruiterName  = get('--recruiter-name');
const recruiterFirstName = recruiterName ? recruiterName.split(/\s+/)[0] : '';
const recruiterTitle = get('--recruiter-title') || 'Recruiter';
const company        = get('--company');
const position       = get('--position');
const context        = get('--context');
const forceGenerate  = argv.includes('--force');
const audience       = get('--audience') || (/engineer|developer|scientist|researcher|\bswe\b/i.test(recruiterTitle) ? 'engineer' : 'recruiter');

if (!recruiterName || !company || !position || !context) {
  console.error([
    '',
    'Missing required args. Usage:',
    '  node RESUMES/recruiter_reengagement.js \\',
    '    --recruiter-name "Jane Smith" \\',
    '    --recruiter-title "Senior Technical Recruiter" \\',
    '    --company "Stripe" \\',
    '    --position "Software Engineer Intern" \\',
    '    --context "3-4 sentences from your research"',
    '',
    'See vault/recruiter_reengagement.md for the full process doc.',
  ].join('\n'));
  process.exit(1);
}

// ── Paths ──────────────────────────────────────────────────────────────────
const ROOT         = path.join(__dirname, '..');
const MASTER_VAULT = path.join(__dirname, 'Gogate_Akash_Master_Vault.md');
const OUTPUTS_DIR  = path.join(__dirname, 'outputs');
const TEMP_TEX     = path.join(OUTPUTS_DIR, '_recruiter_temp.tex');
const EMAIL_OUT    = path.join(OUTPUTS_DIR, 'recruiter_email.md');
const HIRING_AGENT = path.join(__dirname, 'hiring-agent');
const runEval      = argv.includes('--eval');

if (!fs.existsSync(MASTER_VAULT)) {
  console.error(`Master vault not found at: ${MASTER_VAULT}`);
  process.exit(1);
}

// masterVault read moved to generate_jd_md.js

// ── Holistic resume evaluator ────────────────────────────────────────────
function runHiringAgentEval(pdfPath) {
  const scorer = path.join(HIRING_AGENT, 'score.py');
  const venv   = path.join(HIRING_AGENT, '.venv', 'bin', 'python3');
  const python = fs.existsSync(venv) ? venv : 'python3';
  if (!fs.existsSync(scorer)) return;
  console.log('\n[EVAL] Running holistic resume evaluation (Ollama/gemma3:4b)...');
  const res = spawnSync(python, [scorer, pdfPath], {
    encoding: 'utf8', timeout: 120000, cwd: HIRING_AGENT,
  });
  if (res.stdout) console.log(res.stdout.trim());
  if (res.stderr && !res.stderr.includes('INFO')) console.error(res.stderr.trim());
}

function getLastSlotPdf() {
  const rosterPath = path.join(OUTPUTS_DIR, 'jd', 'ROSTER.md');
  if (!fs.existsSync(rosterPath)) return null;
  const roster = fs.readFileSync(rosterPath, 'utf8');
  const match = roster.match(/`([^`]+\.pdf)`[^|]*\| [^|]+ \| [^|]+ \| [^|]+ \|\s*◀/);
  if (match) return path.join(OUTPUTS_DIR, 'jd', match[1]);
  return null;
}

// ── JD text builder (shared by pre-check + generation) ──────────────────
function buildJdText() {
  return [
    position + ' at ' + company,
    '',
    'About ' + company + ': ' + context,
    '',
    'Responsibilities:',
    '- Build and scale software systems core to ' + company + "'s product",
    '- Develop backend services, APIs, and data pipelines across the stack',
    '- Collaborate on engineering projects from design through deployment',
    '- Contribute to AI/ML pipelines, LLM integrations, or agentic features',
    '',
    'Requirements:',
    '- Strong CS fundamentals (algorithms, data structures, systems)',
    '- Experience with Python, JavaScript, Java, or similar',
    '- Comfort with ambiguity and fast iteration in a startup environment',
    '- Familiarity with LLMs, AI agents, or automated research pipelines a plus',
  ].join('\n');
}

// ── ATS pre-check: score existing resumes against JD keywords ─────────
const STOP_WORDS = new Set([
  'about', 'above', 'across', 'after', 'also', 'ambiguity', 'and', 'are', 'at',
  'been', 'before', 'between', 'both', 'build', 'built', 'but', 'by', 'can',
  'collaborate', 'comfort', 'company', 'contribute', 'core', 'data', 'design',
  'develop', 'each', 'engineer', 'engineering', 'experience', 'familiarity',
  'fast', 'for', 'from', 'have', 'intern', 'into', 'iteration', 'java', 'like',
  'looking', 'more', 'not', 'or', 'other', 'our', 'pipelines', 'plausible',
  'prefer', 'product', 'projects', 'requirements', 'responsibilities', 'role',
  'scale', 'seeking', 'similar', 'software', 'some', 'stack', 'startup', 'strong',
  'such', 'systems', 'team', 'that', 'the', 'their', 'then', 'there', 'this',
  'through', 'they', 'using', 'well', 'when', 'where', 'which', 'will', 'with',
  'work', 'your',
]);

function extractJdKeywords(jdText) {
  return [...new Set(
    jdText.toLowerCase()
      .replace(/[^a-z0-9\s#.+]/g, ' ')
      .split(/\s+/)
      .filter(w => w.length >= 4 && !STOP_WORDS.has(w))
  )];
}

function findBestExistingMatch(threshold = 90) {
  const jdText  = buildJdText();
  const keywords = extractJdKeywords(jdText);
  if (keywords.length < 8) return null;

  // Gather domain PDFs + JD slot PDFs (exclude master vault)
  const domainDir = path.join(__dirname, 'outputs');
  const jdDir     = path.join(__dirname, 'outputs', 'jd');
  const pdfs = [];

  const addDir = (dir, prefix) => {
    if (!fs.existsSync(dir)) return;
    fs.readdirSync(dir)
      .filter(f => f.endsWith('.pdf') && !f.includes('Master_Vault') && !f.startsWith('_'))
      .forEach(f => pdfs.push({ absPath: path.join(dir, f), label: prefix + f }));
  };
  addDir(domainDir, '');
  addDir(jdDir, 'jd/');

  if (pdfs.length === 0) return null;

  console.log(`  Checking ${pdfs.length} existing resumes against JD keywords...`);

  // Batch all PDFs into one Python subprocess — avoids per-process startup cost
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
    return null; // pre-check failure is non-blocking
  }
}

// ── Step 1: tailored resume LaTeX (via shared generate_jd_md.js pipeline) ──
async function generateResume() {
  console.log('\n[1/3] Synthesizing JD + generating tailored resume...');

  const jdText = buildJdText();
  const jdWordCount = jdText.trim().split(/\s+/).length;
  if (jdWordCount < 60) console.warn(`  ⚠  Synthesized JD only ${jdWordCount}w — context may be thin; bullet selection quality may be reduced.`);

  const jdTmp = path.join(OUTPUTS_DIR, '_jd_temp.txt');
  fs.writeFileSync(jdTmp, jdText, 'utf8');

  try {
    execSync(
      'node "' + path.join(__dirname, 'generate_jd_md.js') + '" --jd-file "' + jdTmp + '" --company "' + company + '" --role "' + position + '" --tex-out "' + TEMP_TEX + '"',
      { stdio: 'inherit', cwd: __dirname }
    );
  } finally {
    if (fs.existsSync(jdTmp)) fs.unlinkSync(jdTmp);
  }

  return fs.readFileSync(TEMP_TEX, 'utf8');
}

// ── Email validator ─────────────────────────────────────────────────────
function validateEmail(emailText) {
  const violations = [];
  const bodyStart = emailText.indexOf('\n\n');
  const body = bodyStart !== -1 ? emailText.slice(bodyStart).trim() : emailText;
  const wordCount = body.split(/\s+/).filter(Boolean).length;
  if (wordCount < 140) violations.push(`Too short: ${wordCount} words (target 150–200)`);
  if (wordCount > 220) violations.push(`Too long: ${wordCount} words (target 150–200)`);
  const lower = emailText.toLowerCase();
  if (/—| -- /.test(emailText)) violations.push('Em dash found (— or --)');
  for (const t of EVALUATIVE_ADJECTIVES) { if (lower.includes(t)) violations.push(`Evaluative adjective: "${t}"`);
  }
  for (const t of BANNED_VOICE_WORDS) { if (lower.includes(t)) violations.push(`Banned vocab: "${t}"`);
  }
  if (/i hope this/.test(lower)) violations.push('Banned opener: "I hope this..."');
  return violations;
}

// ── Step 2: email draft ───────────────────────────────────────────────────
async function generateEmail(resumeTex) {
  console.log('[2/3] Generating email draft...');
  const senderName = CONTACT.name;
  const senderFirstName = CONTACT.name.split(' ')[0];
  const prompt = `Write a cold outreach email. SENDER: ${senderName} (student reaching out). RECIPIENT: ${recruiterName}, ${recruiterTitle} at ${company}.

This email is FROM ${senderName} TO ${recruiterName}. ${senderFirstName} is a CS student applying for a ${position} role. Do NOT write from ${recruiterName}'s perspective. Write as ${senderFirstName} in first person reaching out TO ${recruiterName}.

Open with "Hi ${recruiterFirstName}," — use FIRST NAME ONLY, never full name, never "Hi ${senderFirstName}".

Research context about ${company} and ${recruiterName} (use for a specific opening hook): ${context}

${senderFirstName}'s resume highlights to reference (pick 1-2 most relevant to ${company}'s work):
${resumeTex.slice(0, 3000)}

${VOICE_RULES}
- Greeting must be exactly "Hi ${recruiterFirstName}," — first name only, never full name.
- No fabricated metrics — reference only numbers present in the resume highlights above.
- 150–200 words total.

Structure:
1. Opening (1–2 sentences): Reference something specific ${senderFirstName} found about ${company} or ${recruiterName}'s work. Shows genuine research.
2. Resume update (1 sentence): ${senderFirstName} has updated their resume; reference 1 specific metric or project most relevant to their work. State the metric plainly.
3. Connection (1–2 sentences): Brief bridge between ${senderFirstName}'s background and what ${company} is doing.
4. CTA (1–2 sentences): A specific, tangible ask — invite ${recruiterFirstName} to a 15-minute coffee chat or call.${audience === 'engineer' ? `
   ENGINEER AUDIENCE: Name the specific researched topic/team/project (from the research context above) you want to hear about, AND connect it back to the resume highlight or metric already referenced earlier in this email. Do not treat these as two separate asks — one sentence should link "their work on X" to "my work on Y" as the reason for the chat. Pattern (adapt freely, don't copy verbatim): "I'd love 15 minutes to hear more about ${company}'s work on [researched topic/team], especially given my own work on [resume item/metric already mentioned above]." The job interest is implied — do NOT say you're looking for a role or ask about hiring. This reads as one engineer curious about another engineer's work, not a candidate pitching a recruiter.` : ` Anchor the ask to something concrete you know about ${company}: reference their specific technology, application area, or a problem space from the research context. Pattern (adapt freely, don't copy verbatim): "I'd love a 15-minute chat about how you're applying [${company} technology] to [specific application]." The job interest is implied — do NOT say you're looking for a role or ask about hiring. Make the ask about genuine curiosity.`}

SELF-CHECK before outputting:
1. Word count 150–200 (count body only, not subject line)
2. Zero em dashes (— or --) anywhere in the body
3. No evaluative adjective around a metric: impressive, significant, remarkable, major
4. None of these banned words: passionate about, leveraged, synergy, impactful, seamlessly, delve, robust, comprehensive, meticulous, nuanced, tapestry
5. Greeting is exactly "Hi ${recruiterFirstName}," — first name only, never full name
6. No opener "I hope this finds you well" or any similar variant
7. Written BY ${senderFirstName} TO ${recruiterName} — never from ${recruiterName}\'s perspective
8. If audience is engineer: CTA names the specific researched topic AND ties back to a resume item already mentioned above — not a generic "let's chat" ask
9. No signature block after sign-off — no contact info, phone, email, GitHub, LinkedIn, or portfolio (appended programmatically)
Rewrite any sentence that violates these rules.

Output format — include both lines:
Subject: [Write a specific subject line referencing something real about ${company} or the research context — NOT a generic "Updated Resume" line]

[email body here — written BY ${senderFirstName} TO ${recruiterName}]

CRITICAL: End the email body after the sign-off (e.g. "Thanks,\n${senderFirstName}"). Do NOT include a signature block, contact info, phone number, email address, GitHub, LinkedIn, or portfolio URL. Those are appended programmatically. If you include them, they will appear twice with wrong information.`;

  let email = callClaude(prompt, 'claude-haiku-4-5-20251001');

  // Strip any hallucinated signature block the model may have appended
  const sigIdx = email.indexOf('\n--\n');
  if (sigIdx !== -1) email = email.slice(0, sigIdx);

  for (let attempt = 1; attempt <= 2; attempt++) {
    const violations = validateEmail(email);
    if (violations.length === 0) break;
    if (attempt === 2) {
      console.log(`  Email: ${violations.length} violation(s) remain after correction (proceeding):`);
      violations.forEach(v => console.log(`    ! ${v}`));
      break;
    }
    console.log(`  Email: ${violations.length} violation(s) found — correcting...`);
    violations.forEach(v => console.log(`    ! ${v}`));
    const fix = [
      'Correct this cold outreach email. Fix ONLY the listed violations. Keep everything else unchanged.',
      'Return the corrected email with Subject: line then body. No commentary.',
      '',
      'VIOLATIONS TO FIX:',
      ...violations.map((v, i) => `${i + 1}. ${v}`),
      '',
      'EMAIL:',
      email,
    ].join('\n');
    email = callClaude(fix, 'claude-haiku-4-5-20251001');
  }
  return email;
}

// ── Main ───────────────────────────────────────────────────────────────────
(async () => {
  // ATS pre-check: recommend existing resume if it already matches well enough
  if (!forceGenerate) {
    const match = findBestExistingMatch(90);
    if (match) {
      console.log(`\n✓  Existing resume already covers ${match.score}% of JD keywords:`);
      console.log(`   ${match.label}`);
      console.log('\nRecommendation: Use this resume instead of generating a new one.');
      console.log('To generate anyway: re-run with --force flag.\n');
      process.exit(0);
    }
  }

  try {
    const resumeTex = await generateResume();
    const email     = await generateEmail(resumeTex);

    // Signature appended after Claude-generated body. Pulled from contact.config.json
    // (see latex_contract.js) so this is identity-free when committed to a public repo.
    const signature = [
      '',
      '--',
      CONTACT.name,
      `${CONTACT.phone}  |  ${CONTACT.email1}  |  ${CONTACT.email2}`,
      `${CONTACT.linkedin}  |  ${CONTACT.github}`,
      'Resume attached',
    ].join('\n');

    const emailWithSig = email + '\n' + signature;

    // Save email draft BEFORE PDF compilation so it's always written
    fs.mkdirSync(OUTPUTS_DIR, { recursive: true });
    const emailFile = [
      `# Recruiter Email — ${company} (${new Date().toISOString().slice(0, 10)})`,
      `**Recruiter:** ${recruiterName}, ${recruiterTitle}`,
      `**Position:** ${position}`,
      '',
      '---',
      '',
      emailWithSig,
    ].join('\n');
    fs.writeFileSync(EMAIL_OUT, emailFile, 'utf8');

    // Print email to terminal
    const LINE = '═'.repeat(62);
    console.log(`\n${LINE}`);
    console.log('EMAIL DRAFT');
    console.log(LINE);
    console.log(emailWithSig);
    console.log(LINE);
    console.log(`\nEmail saved → RESUMES/outputs/recruiter_email.md`);

    // Compile PDF via existing rotation pipeline. generate_jd_md.js already
    // wrote TEMP_TEX, and page-fit trims that file in place, so it is compiled
    // from disk rather than rewritten from the in-memory copy.
    console.log('[3/3] Compiling resume PDF...');
    execSync(
      `node "${path.join(__dirname, 'generate_jd_resume.js')}" --tex "${TEMP_TEX}" --company "${company}" --role "${position}"`,
      { stdio: 'inherit', cwd: __dirname }
    );

    // Clean up temp LaTeX on success
    if (fs.existsSync(TEMP_TEX)) fs.unlinkSync(TEMP_TEX);

    console.log(`Resume PDF  → RESUMES/outputs/jd/ (see ROSTER.md for filename)\n`);

    // Optional holistic evaluation
    if (runEval) {
      const pdfPath = getLastSlotPdf();
      if (pdfPath && fs.existsSync(pdfPath)) runHiringAgentEval(pdfPath);
    }

  } catch (err) {
    console.error('\nError:', err.message);
    process.exit(1);
  }
})();
