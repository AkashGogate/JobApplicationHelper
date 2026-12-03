'use strict';
// vault_assembler.js — hybrid domain resume bullet generator
// Reads master vault → selects sections per domain (rule-based) →
// calls claude CLI (--print mode) to condense XYZ bullets to printable format →
// writes drafts to outputs/drafts/
//
// Usage:
//   node vault_assembler.js                    # all 7 domains
//   node vault_assembler.js SWE_General FinTech # specific domains
//   node vault_assembler.js --dry-run           # selection only, no API calls

const path             = require('path');
const fs               = require('fs');
const os               = require('os');
const { execFileSync } = require('child_process');

const CLAUDE_BIN = path.join(os.homedir(), '.local', 'bin', 'claude');

const RESUMES_DIR = __dirname;
const VAULT_PATH  = path.join(RESUMES_DIR, 'Gogate_Akash_Master_Vault.md');
const DRAFTS_DIR  = path.join(RESUMES_DIR, 'outputs', 'drafts');

// ── domain configuration ─────────────────────────────────────────────────────
// tracks: substring matches against "Track framing:" in vault notes (case-insensitive)
// atsLabel: how vault TAILORING BRIEF labels this domain's ATS keyword cluster
// roleFitLabel: how vault ROLE-FIT NOTES BY TRACK labels this domain

const DOMAINS = {
  SWE_General:      { tracks: ['SWE'],                        atsLabel: 'SWE',                  roleFitLabel: 'SWE' },
  FinTech:          { tracks: ['FinTech'],                    atsLabel: 'FinTech',               roleFitLabel: 'FinTech' },
  AIML_Engineering: { tracks: ['AI/ML', 'MLOps'],             atsLabel: 'AI/ML Engineering',     roleFitLabel: 'AI/ML Engineering' },
  AIML_HealthTech:  { tracks: ['AI/ML', 'HealthTech'],        atsLabel: 'AIML_HealthTech',       roleFitLabel: null },  // hybrid — no single vault label
  DataScience:      { tracks: ['Data Science', 'AI/ML'],      atsLabel: 'Data Science',          roleFitLabel: 'Data Science' },
  CompBio_Research: { tracks: ['CompBio', 'Research'],        atsLabel: 'CompBio/Bioinformatics',roleFitLabel: 'CompBio/Research' },
  HealthTech:       { tracks: ['HealthTech'],                 atsLabel: 'HealthTech',            roleFitLabel: 'HealthTech' },
};

// Banned terms from generate_latex.js — these cause compile errors in every domain resume
const BANNED = [
  'trading', 'bloomberg', 'derivatives', 'sharpe ratio', 'monte carlo',
  'market data', 'financial modeling', 'epic', 'cerner', 'dicom',
  'snomed', 'loinc', 'telehealth', 'remote monitoring',
];

// Allowed action verbs from generate_latex.js ACTION_VERB_RE (compile-time enforced)
const ACTION_VERBS = [
  'built','engineered','designed','developed','implemented','architected',
  'trained','validated','deployed','created','reduced','increased',
  'optimized','automated','led','managed','directed','founded','scaled',
  'collaborated','generated','improved','produced','delivered','drove',
  'achieved','established','launched','maintained','integrated','extracted',
  'analyzed','tested','wrote','published','earned','served','taught',
  'coached','expanded','applied',
].join(', ');

// ── vault parsing ─────────────────────────────────────────────────────────────

function parseVault(md) {
  const lines = md.split('\n');
  const atsClusters  = {};   // atsLabel → keyword string
  const roleFitNotes = {};   // roleFitLabel → note string
  const entries      = [];   // { section, header, bullets[], vaultNote }

  let phase      = 'pre';    // 'pre' | 'brief' | 'resume'
  let curSection = null;
  let curEntry   = null;

  const pushEntry = () => { if (curEntry) { entries.push(curEntry); curEntry = null; } };

  for (const raw of lines) {
    const l = raw.trimEnd();

    if (l === '## TAILORING BRIEF')       { phase = 'brief';  continue; }
    if (l === '## FULL ANNOTATED RESUME') { phase = 'resume'; continue; }

    // ── tailoring brief: extract ATS clusters and role-fit notes ──
    if (phase === 'brief') {
      // ATS cluster lines: **Label:** keywords...
      const atsM = l.match(/^\*\*([^*:]+):\*\*\s*(.+)$/);
      if (atsM) atsClusters[atsM[1].trim()] = atsM[2].trim();

      // Role-fit lines: - **Label**: note...
      const rfM = l.match(/^-\s+\*\*([^*:]+)\*\*:\s*(.+)$/);
      if (rfM) roleFitNotes[rfM[1].trim()] = rfM[2].trim();
      continue;
    }

    if (phase !== 'resume') continue;

    // Major section headers (### level)
    if (l.startsWith('### ')) {
      pushEntry();
      const sec = l.slice(4).trim().toUpperCase();
      curSection = ['EXPERIENCE','TECHNICAL PROJECTS','LEADERSHIP','PUBLICATIONS'].includes(sec) ? sec : null;
      continue;
    }

    // Entry headers: #### for experience/projects
    if (l.startsWith('#### ')) {
      pushEntry();
      curEntry = { section: curSection, header: l.slice(5).trim(), bullets: [], vaultNote: '' };
      continue;
    }

    // Leadership entries use **Name** format (not ####)
    if (curSection === 'LEADERSHIP' && l.startsWith('**') && !l.startsWith('> **[VAULT')) {
      pushEntry();
      curEntry = { section: 'LEADERSHIP', header: l, bullets: [], vaultNote: '' };
      continue;
    }

    if (!curEntry) continue;

    if (l.startsWith('- '))              curEntry.bullets.push(l.slice(2).trimEnd());
    else if (l.startsWith('> **[VAULT')) curEntry.vaultNote = l.replace(/^>\s*/, '').trimEnd();
  }
  pushEntry();

  return { atsClusters, roleFitNotes, entries };
}

// Returns true if this vault entry applies to the given domain
function entryApplies(entry, tracks) {
  if (!entry.vaultNote) return true;
  const note = entry.vaultNote.toLowerCase();
  const idx  = note.indexOf('track framing:');
  if (idx === -1) return true;  // no track framing = applies everywhere
  const tf = note.slice(idx);
  return tracks.some(t => tf.includes(t.toLowerCase()));
}

// ── Claude prompt — aligned with resume_editing_guidelines.md + BULLET_FORMAT_SPEC.md ──

function buildPrompt(domain, domainCfg, relevantEntries, atsClusters, roleFitNotes) {
  // Resolve ATS keywords for this domain
  const atsKeywords = domainCfg.atsLabel === 'AIML_HealthTech'
    ? [atsClusters['AI/ML Engineering'] || '', atsClusters['HealthTech'] || ''].join(', ')
    : (atsClusters[domainCfg.atsLabel] || '(see vault track framing per entry)');

  // Resolve role-fit note
  const roleFit = domainCfg.roleFitLabel
    ? (roleFitNotes[domainCfg.roleFitLabel] || '(use track framing from vault notes)')
    : 'Lead Kendziorski (AI/ML) + HealthTech clinical work (Lotus Health) → combined AI/ML + clinical framing';

  // Format the vault entries for the prompt
  const entrySections = relevantEntries.map(e => {
    const bullets = e.bullets.map((b, i) => `  [Bullet ${i + 1}] ${b}`).join('\n');
    return `### VAULT ENTRY — ${e.section}: ${e.header}
${bullets}
  [VAULT NOTE] ${e.vaultNote || '(none)'}`;
  }).join('\n\n');

  return `You are condensing master vault resume bullets into printable domain resume bullets for Akash Gogate's **${domain}** resume.

The vault bullets are in Google XYZ FAANG format (long, exhaustive). Your job is to condense each into a short, ATS-optimized printable bullet following the rules below exactly.

---

## PART 1 — HARD FORMAT CONSTRAINTS (compile-time enforced by generate_latex.js)

These rules are non-negotiable. Violations cause PDF compile errors or validation failures.

| Rule | Requirement |
|------|-------------|
| Word count | ≤ 20 words per bullet (strictly enforced; warnings above 20) |
| Action verb | Must start with one of: ${ACTION_VERBS} |
| Metric | Must contain ≥ 1 specific metric: number, %, time delta, record count, benchmark score, accuracy, team size, latency, rank |
| Bold | Wrap the single most impactful metric in **double asterisks** — renders bold+underlined in PDF |
| Banned terms | NEVER use any of: ${BANNED.join(', ')} — these cause PDF compile errors |

---

## PART 2 — BULLET FORMAT STANDARD (from resume_editing_guidelines.md Part 3)

All bullets follow Google XYZ format: *Accomplished [X] as measured by [Y] by doing [Z]*

- **X** = the outcome or result (lead with most impressive fact)
- **Y** = the metric that proves it (the bolded stat)
- **Z** = the action / method — pack domain-relevant tech keywords here

Template: \`[Action verb] [outcome] via/achieving/with **[bold metric]**; [Z keywords for ATS]\`

Rules:
- Under 20 words
- Metric-driven (real numbers only — never fabricate)
- Strong past-tense action verb at start
- Pack ATS keywords densely — exact strings matter for automated screening
- Drop articles (a/an/the) and filler words when space is tight
- No passive voice

---

## PART 3 — CONDENSATION METHOD (from BULLET_FORMAT_SPEC.md §5)

For each vault bullet:
1. Identify **X** (outcome) and **Y** (metric) — these become the short bullet core
2. Extract **Z** tools/technologies from the vault bullet that match the target domain's ATS keywords
3. Condense: [Action verb] [X outcome] achieving/via **[bold Y metric]**; [Z domain keywords]
4. Verify: starts with action verb, has bolded metric, ≤ 20 words, uses domain ATS keywords

---

## PART 4 — VAULT CONSTRAINTS (from resume_editing_guidelines.md Part 1)

- NEVER invent experience — only use terms from the vault bullet or its [VAULT NOTE]
- NEVER fabricate metrics — use only numbers present in the source vault bullet
- NEVER use the banned terms listed above
- NEVER claim AWS/GCP/Azure production experience (not in vault)

---

## DOMAIN: ${domain}

**ATS Keywords to prioritize:** ${atsKeywords}

**Role-Fit Note (ordering + emphasis):** ${roleFit}

---

## VAULT ENTRIES TO CONDENSE

${entrySections}

---

## TASK

For each vault entry above:

1. Read the [VAULT NOTE]'s "Track framing:" for the **${domain}** domain — it specifies which bullets to include and what emphasis to use (e.g. "bullet 1 only", "all bullets", "condense bullets 1+2")
2. Follow that guidance: skip bullets excluded by track framing, combine if instructed, include all if "all bullets" is stated
3. Condense each selected bullet to ≤ 20 words following Parts 1–3 above
4. Use the domain's ATS keywords from Part 4 where they fit naturally — do not stuff awkwardly

**Output format — markdown only, no explanation:**

### [SECTION: Entry Name]
- [condensed bullet]
- [condensed bullet]

If a vault entry does not apply to ${domain} based on its track framing, output nothing for that entry.`;
}

// ── main ──────────────────────────────────────────────────────────────────────

async function main() {
  if (!fs.existsSync(CLAUDE_BIN)) {
    console.error(`Error: claude binary not found at ${CLAUDE_BIN}\nInstall Claude Code CLI first.`);
    process.exit(1);
  }

  const vault  = fs.readFileSync(VAULT_PATH, 'utf8');
  const { atsClusters, roleFitNotes, entries } = parseVault(vault);

  const args    = process.argv.slice(2).filter(a => !a.startsWith('--'));
  const dryRun  = process.argv.includes('--dry-run');
  const domains = args.length > 0 ? args : Object.keys(DOMAINS);

  const unknowns = domains.filter(d => !DOMAINS[d]);
  if (unknowns.length) { console.error(`Unknown domains: ${unknowns.join(', ')}\nValid: ${Object.keys(DOMAINS).join(', ')}`); process.exit(1); }

  fs.mkdirSync(DRAFTS_DIR, { recursive: true });

  for (const domain of domains) {
    const cfg      = DOMAINS[domain];
    const relevant = entries.filter(e => entryApplies(e, cfg.tracks));

    console.log(`\n[${domain}] ${relevant.length} vault entries selected`);

    if (dryRun) {
      console.log('  Entries:', relevant.map(e => e.header.slice(0, 50)).join('\n           '));
      continue;
    }

    const prompt = buildPrompt(domain, cfg, relevant, atsClusters, roleFitNotes);

    process.stdout.write(`  Calling claude --print...`);
    const raw = execFileSync(CLAUDE_BIN, ['--print'], {
      input:     prompt,
      encoding:  'utf8',
      maxBuffer: 10 * 1024 * 1024,
      timeout:   180_000,
    });
    process.stdout.write(` done\n`);

    const output   = raw.trim();
    const draftMD  = `# ${domain} — Generated Bullets\n_Source: vault_assembler.js — review before applying to domain MD_\n\n${output}\n`;
    const outPath  = path.join(DRAFTS_DIR, `${domain}_bullets.md`);

    fs.writeFileSync(outPath, draftMD);
    console.log(`  Draft → ${outPath}`);
    console.log(output);
  }

  console.log('\nDone. Review drafts in outputs/drafts/ before applying to domain MDs.');
}

main().catch(err => { console.error(err.message); process.exit(1); });
