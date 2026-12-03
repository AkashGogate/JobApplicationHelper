#!/usr/bin/env node
'use strict';
// generate_latex.js — Jake's LaTeX template pipeline (domain + JD resumes)
// Domain mode: node RESUMES/generate_latex.js [--all | Domain1 Domain2 ...] [--no-overwrite]
// Single-file mode: node RESUMES/generate_latex.js --md <file.md> [--out <dir>]
// Output: RESUMES/outputs/<name>.tex + compiled PDF

const fs   = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const { scoreBullet, formatParts, LOW_IMPACT } = require('./impact_score');

const RESUMES_DIR  = __dirname;
const OUTPUTS_DIR  = path.join(RESUMES_DIR, 'outputs');
const TECTONIC     = '/opt/homebrew/bin/tectonic';

const BANNED = [
  'scalable','seamlessly','robust','leverage','leveraged','leveraging','innovative',
  'cutting-edge','best-in-class','synergy','comprehensive','holistic','next-generation',
  'transformative','game-changing','revolutionary','disruptive','paradigm','ecosystem',
  'forward-thinking','thought-leader','dynamic','proactive','impactful',
  'empower','empowered','empowering','streamline','streamlined','streamlining',
  'facilitate','facilitated','facilitating','utilize','utilized','utilizing',
  'orchestrate','orchestrated','orchestrating','spearhead','spearheaded','spearheading',
  'champion','championed','pioneered','revolutionized','disrupted',
  'snomed','loinc','telehealth','remote monitoring','pytest',
  'provider-agnostic','provider agnostic','hallucination-free','deterministic python',
  'compliance-grade','mission-critical','idempotent','zero data loss','at scale',
  'high-throughput','high throughput','zero-loss','fault-tolerant','at-scale',
  'nlp query interface','ml inference','interchangeably without code changes',
];

// Terms on BANNED that are precise technical vocabulary inside one domain
// rather than filler everywhere. Exempted per-domain so an infra resume can use
// the words infra JDs actually screen for, without reopening them corpus-wide.
// Deliberately NOT exempted anywhere: 'mission-critical' and 'at scale' — both
// are vague intensifiers that survive a rewrite unchanged, which is the test for
// filler. Precise terms name a property ('idempotent', 'fault-tolerant'); vague
// ones assert importance. 'pytest' is also never exempted — it is banned corpus-wide
// by user rule, and generate_jd_md.js strips it from generated Technologies rows.
const BANNED_EXEMPTIONS = {
  Infrastructure: [
    'fault-tolerant', 'idempotent', 'high-throughput', 'high throughput',
    'zero data loss', 'zero-loss', 'provider-agnostic', 'provider agnostic',
  ],
  LLM_Agents: ['provider-agnostic', 'provider agnostic'],
};

const ACTION_VERB_RE = /^(built|engineered|designed|developed|implemented|architected|trained|validated|deployed|created|reduced|increased|optimized|automated|led|managed|directed|founded|scaled|collaborated|generated|improved|produced|delivered|drove|achieved|established|launched|maintained|integrated|extracted|analyzed|tested|wrote|published|earned|served|taught|coached|expanded|applied|defined|directed|eliminated|extended|won|identified|computed|screened|cut|advanced|accelerated|saved|raised|outperformed)(?:\s|$)/i;

// Terms that must never reach a rendered PDF regardless of document type:
// personally-set bans and program names barred from anything public.
const HARD_BANNED = ['pytest', 'c2imera', 'oc2elot'];
const COVERAGE_PCT_RE = /\d+\s*%[^.]{0,40}\bcoverage\b|\bcoverage\b[^.]{0,40}\d+\s*%/i;

// vaultMode renders the master vault, whose bullets are Google-XYZ and
// unlimited by spec §MASTER VAULT BULLET FORMAT. Domain-resume polish rules
// (marketing-term bans, semicolons, 35-word cap) do not apply to it; the hard
// content bans still do.
function validate(md, filePath, opts = {}) {
  const vaultMode = !!opts.vault;
  const name = require('path').basename(filePath);
  const domain = name.replace(/^Gogate_Akash_/, '').replace(/\.md$/, '');
  const exempt = new Set(BANNED_EXEMPTIONS[domain] || []);
  const errors = [], warnings = [];
  md.split('\n').forEach((raw, idx) => {
    const line = raw.trim();
    if (!line.startsWith('- ')) return;
    const bullet = line.replace(/^-\s*/, '').replace(/\*\*/g, '').trim();
    const num = idx + 1;
    // "dynamic" is banned as a marketing adjective; "dynamic programming" is an
    // algorithm name in the SWE ATS cluster and must survive the scan.
    const banScan = bullet.toLowerCase().replace(/dynamic programming/g, 'memoized dp');
    for (const term of (vaultMode ? HARD_BANNED : BANNED)) {
      if (!vaultMode && exempt.has(term)) continue;
      if (banScan.includes(term))
        errors.push(`${name}:${num}: banned term "${term}" — "${bullet.slice(0, 55)}"`);
    }
    if (vaultMode && COVERAGE_PCT_RE.test(bullet))
      errors.push(`${name}:${num}: coverage percentage (barred from every resume) — "${bullet.slice(0, 55)}"`);
    if (!vaultMode && bullet.split(/\s+/).length > 35)
      warnings.push(`${name}:${num}: ${bullet.split(/\s+/).length} words (max 35) — "${bullet.slice(0, 55)}…"`);
    if (!vaultMode && !ACTION_VERB_RE.test(bullet))
      warnings.push(`${name}:${num}: no action verb — "${bullet.slice(0, 55)}"`);
    // Impact is graded, not binary. A bare digit is a poor proxy — see impact_score.js.
    const { score, parts } = scoreBullet(line.replace(/^-\s*/, ''), { dir: RESUMES_DIR });
    if (!vaultMode && score < LOW_IMPACT)
      warnings.push(`${name}:${num}: low impact ${score}/100 [${formatParts(parts)}] — "${bullet.slice(0, 55)}"`);
    if (!vaultMode && bullet.includes(';'))
      errors.push(`${name}:${num}: semicolon in bullet (§11.4) — "${bullet.slice(0, 55)}"`);
  });
  return { errors, warnings };
}

const ALL_DOMAINS = [
  'SWE_General', 'AIML_Engineering', 'AIML_HealthTech',
  'DataScience', 'FinTech', 'HealthTech_Industry', 'CompBio_Industry',
  'CompBio_Research', 'HealthTech', 'General', 'LLM_Agents',
  'Infrastructure', 'FullStack',
  'Jump',
];

// CONTACT is loaded from a local, gitignored contact.config.json so this
// pipeline can be reused by anyone who forks the repo without editing code.
// contact.config.example.json ships with the repo as the fallback/template;
// copy it to contact.config.json and fill in your own real details.
const CONTACT_CONFIG_PATH         = path.join(RESUMES_DIR, 'contact.config.json');
const CONTACT_CONFIG_EXAMPLE_PATH = path.join(RESUMES_DIR, 'contact.config.example.json');
const CONTACT = JSON.parse(fs.readFileSync(
  fs.existsSync(CONTACT_CONFIG_PATH) ? CONTACT_CONFIG_PATH : CONTACT_CONFIG_EXAMPLE_PATH,
  'utf8'
));

const LOCATION_MAP = {
  'leidos':            '',
  'kendziorski':       '',
  'inspirit':          '',
  'princeton racket':  '',
  'tennis racket':     '',
  'tel:':              '',
  'ideathon':          '',
};

const LEADERSHIP_TITLES = {
  'tennis racket stringing': 'Founder & Owner',
  'tel:':                    '',
  'ideathon':                '',
};

// ── LaTeX escaping ───────────────────────────────────────────────────────────
function escapeTex(s) {
  return String(s)
    .replace(/\\/g,  '\\textbackslash{}')
    .replace(/&/g,   '\\&')
    .replace(/%/g,   '\\%')
    .replace(/\$/g,  '\\$')
    .replace(/#/g,   '\\#')
    .replace(/_/g,   '\\_')
    .replace(/\{/g,  '\\{')
    .replace(/\}/g,  '\\}')
    .replace(/~/g,   '\\textasciitilde{}')
    .replace(/\^/g,  '\\textasciicircum{}')
    .replace(/→/g,   '$\\rightarrow$')
    .replace(/–/g,   '--')
    .replace(/—/g,   '---')
    .replace(/"/g,   "''")
    .replace(/"/g,   "``")
    .replace(/'/g,   "'")
    .replace(/'/g,   "'");
}

// Extract ordered labeled links from a project header segment.
// A markdown label keeps its text unless the label is itself a bare domain/path,
// which preserves the long-standing "Github Link" rendering for existing entries.
function parseLinks(raw) {
  const out = [];
  if (!raw) return out;
  const looksLikeUrl = t => /^\s*(https?:\/\/)?[\w.-]+\.[a-z]{2,}(\/|$)/i.test(t);
  const mdRe = /\[([^\]]*)\]\(([^)]+)\)/g;
  let m, found = false;
  while ((m = mdRe.exec(raw)) !== null) {
    found = true;
    const label = m[1].trim();
    out.push({ text: (!label || looksLikeUrl(label)) ? 'Github Link' : label, url: m[2].trim() });
  }
  if (found) return out;
  const bare = raw.match(/https?:\/\/[^)\s|]+/);
  if (bare) { out.push({ text: 'Github Link', url: bare[0] }); return out; }
  const plain = raw.replace(/[()]/g, '').trim();
  if (plain.includes('github.com')) out.push({ text: 'Github Link', url: 'https://' + plain });
  return out;
}

// Convert markdown inline (**bold**, *italic*, (url), [t](u)) to LaTeX
// After calling this, the result is LaTeX-safe
function mdToTex(text) {
  // Protect content we've converted (avoid double-processing)
  const parts = [];
  let buf = text;

  // Phase 1: extract markdown links [text](url)
  buf = buf.replace(/\[([^\]]*)\]\(([^)]+)\)/g, (_, t, u) => {
    const i = parts.length;
    parts.push(`\\href{${u}}{${escapeTex(t)}}`);
    return `\x00P${i}\x00`;
  });

  // Phase 2: extract bare url parens (https://...)
  buf = buf.replace(/\(https?:\/\/([^)\s]+)\)/g, (_, urlSuffix) => {
    const i = parts.length;
    const url = 'https://' + urlSuffix;
    parts.push(`(\\href{${url}}{\\underline{Github Link}})`);
    return `\x00P${i}\x00`;
  });

  // Phase 3: extract **bold**
  buf = buf.replace(/\*\*([^*]+)\*\*/g, (_, content) => {
    const i = parts.length;
    parts.push(`\\textbf{${escapeTex(content)}}`);
    return `\x00P${i}\x00`;
  });

  // Phase 4: extract *italic*
  buf = buf.replace(/\*([^*]+)\*/g, (_, content) => {
    const i = parts.length;
    parts.push(`\\textit{${escapeTex(content)}}`);
    return `\x00P${i}\x00`;
  });

  // Phase 5: escape remaining plain text
  buf = escapeTex(buf);

  // Phase 6: restore protected parts
  buf = buf.replace(/\\x00P(\d+)\\x00/g, (_, i) => parts[parseInt(i)]);
  buf = buf.replace(/\x00P(\d+)\x00/g, (_, i) => parts[parseInt(i)]);

  return buf;
}

function getLocation(org) {
  const l = org.toLowerCase();
  for (const [k, v] of Object.entries(LOCATION_MAP)) if (l.includes(k)) return v;
  return '';
}

function getLeadershipTitle(org) {
  const l = org.toLowerCase();
  for (const [k, v] of Object.entries(LEADERSHIP_TITLES)) if (l.includes(k)) return v;
  return '';
}

// ── Parser ───────────────────────────────────────────────────────────────────
function parseDomainMd(content) {
  const lines = content.split('\n');
  const data  = { edu: {}, coursework: [], tech: [], experience: [], projects: [], leadership: [] };
  let section = null, entry = null;

  for (const raw of lines) {
    const line = raw.trimEnd();

    if (line.startsWith('# ') || line.startsWith('> ') || line === '---') continue;

    if (line.startsWith('## ')) {
      section = line.replace('## ', '').trim();
      entry   = null;
      continue;
    }

    // Experience/Leadership entry headers
    if (line.startsWith('### ')) {
      const hdr   = line.replace(/^###\s*/, '').replace(/\*\*/g, '').trim();
      const parts = hdr.split(' | ').map(s => s.trim());
      const isResearch = section === 'RESEARCH EXPERIENCE';
      const isIndustry = section === 'INDUSTRY EXPERIENCE';

      if (section === 'EXPERIENCE' || isResearch || isIndustry) {
        entry = { company: parts[0] || '', title: parts[1] || '', date: parts[2] || '', location: getLocation(parts[0] || ''), bullets: [] };
        data.experience.push(entry);
      } else if (section === 'LEADERSHIP') {
        const org  = parts[0] || '';
        const has3 = parts.length >= 3;
        entry = {
          org,
          title:    has3 ? parts[1] : getLeadershipTitle(org),
          date:     has3 ? parts[2] : (parts[1] || ''),
          location: getLocation(org),
          bullets:  [],
        };
        data.leadership.push(entry);
      } else if (section === 'TECHNICAL PROJECTS') {
        const name = parts[0] || '';
        // Date is always the last segment; every segment between name and date
        // is a link, so a project may carry any number of them.
        const date = parts.length >= 2 ? parts[parts.length - 1] : '';
        const links = parts.length >= 3 ? parts.slice(1, -1).flatMap(parseLinks) : [];
        entry = { name, links, date, bullets: [] };
        data.projects.push(entry);
      }
      continue;
    }

    // Bullets
    if (line.startsWith('- ') && entry) {
      entry.bullets.push(line.replace(/^-\s*/, '').trim());
      continue;
    }

    // EDUCATION
    if (section === 'EDUCATION') {
      if (line.match(/\*\*[^*]+\*\*\s*[—-]/)) {
        const m = line.match(/\*\*([^*]+)\*\*\s*[—-]+\s*(.+)/);
        if (m) { data.edu.school = m[1].trim(); data.edu.date = m[2].trim(); }
      } else if (line.includes('Bachelor') || line.includes('Master')) {
        data.edu.degree = line.trim();
        const gm = line.match(/(\d+\.\d+)\s*GPA/);
        if (gm) data.edu.gpa = gm[1];
      } else if (line.startsWith('Coursework:')) {
        data.coursework = line.replace('Coursework:', '').split(',').map(c => c.trim()).filter(Boolean);
      }
      continue;
    }

    // TECHNOLOGIES
    if (section === 'TECHNOLOGIES') {
      const m = line.match(/^\*\*([^*]+):\*\*\s*(.+)/);
      if (m) data.tech.push({ category: m[1].trim(), items: m[2].trim() });
      continue;
    }

    // TECHNICAL PROJECTS — project header lines
    if (section === 'TECHNICAL PROJECTS') {
      const m = line.match(/^\*\*([^*]+)\*\*\s*(.*?)\s*(?:—|–|---)\s*(.+)$/);
      if (m) {
        const name = m[1].trim(), urlPart = m[2].trim(), date = m[3].trim();
        entry = { name, links: parseLinks(urlPart), date, bullets: [] };
        data.projects.push(entry);
      }
      continue;
    }
  }

  return data;
}

// ── LaTeX template ───────────────────────────────────────────────────────────
// §16 page fill: each domain's content height differs, so the shared -0.812in
// left every resume 0.4-3.9pt short of the 785.0pt target. Nudge per domain;
// the relationship is exactly linear (1pt topmargin = 1pt yMax, verified).
const TOPMARGIN_BASE = -0.812;
const TOPMARGIN_GAP_PT = {
  AIML_Engineering: 1.3,
  AIML_HealthTech: 2.6,
  CompBio_Industry: 2.6,
  CompBio_Research: 1.6,
  DataScience: 0.8,
  FinTech: 0.4,
  FullStack: 0.7,
  General: 0.9,
  HealthTech: 3.9,
  HealthTech_Industry: 0.8,
  Infrastructure: 0.8,
  Jump: 1.1,
  LLM_Agents: 0.8,
  SWE_General: 0.4,
};
const topMarginFor = label => {
  const d = String(label).replace(/^Gogate_Akash_/, '');
  return (TOPMARGIN_BASE + (TOPMARGIN_GAP_PT[d] || 0) / 72.27).toFixed(4);
};

function generateLatex(data, domainLabel, opts = {}) {
  const { name, phone, email1, email2, linkedin, github, location } = CONTACT;

  const header = `%% Auto-generated by generate_latex.js — ${domainLabel}
\\documentclass[letterpaper,11pt]{article}

\\usepackage{latexsym}
\\usepackage[empty]{fullpage}
\\usepackage{titlesec}
\\usepackage[usenames,dvipsnames]{color}
\\usepackage{verbatim}
\\usepackage{enumitem}
\\usepackage[hidelinks]{hyperref}
\\usepackage{fancyhdr}
\\usepackage[english]{babel}
\\usepackage{tabularx}
\\usepackage{multicol}
\\setlength{\\multicolsep}{-3.0pt}
\\setlength{\\columnsep}{-1pt}
\\pagestyle{fancy}
\\fancyhf{}
\\fancyfoot{}
\\renewcommand{\\headrulewidth}{0pt}
\\renewcommand{\\footrulewidth}{0pt}

\\addtolength{\\oddsidemargin}{-0.6in}
\\addtolength{\\evensidemargin}{-0.5in}
\\addtolength{\\textwidth}{1.19in}
\\addtolength{\\topmargin}{${topMarginFor(domainLabel)}in}
\\addtolength{\\textheight}{1.73in}

\\urlstyle{same}
\\raggedbottom
\\raggedright
\\setlength{\\tabcolsep}{0in}

\\titleformat{\\section}{\\vspace{-4pt}\\scshape\\raggedright\\large\\bfseries}{}{0em}{}[\\color{black}\\titlerule \\vspace{-3pt}]
\\titlespacing*{\\section}{0pt}{3pt}{5pt}


%% Custom commands
\\newcommand{\\resumeItem}[1]{\\item\\small{{#1 \\vspace{-2pt}}}}
\\newcommand{\\resumeSubheading}[4]{
  \\vspace{-2pt}\\item
    \\begin{tabular*}{1.0\\textwidth}[t]{l@{\\extracolsep{\\fill}}r}
      \\textbf{#1} & \\textbf{\\small #2} \\\\
      \\multicolumn{2}{l}{\\textit{\\small#3}} \\\\
    \\end{tabular*}\\vspace{-7pt}
}
\\newcommand{\\resumeProjectHeading}[2]{
    \\item
    \\begin{tabular*}{1.001\\textwidth}{l@{\\extracolsep{\\fill}}r}
      \\small#1 & \\textbf{\\small #2}\\\\
    \\end{tabular*}\\vspace{-7pt}
}
\\newcommand{\\resumeSubItem}[1]{\\resumeItem{#1}\\vspace{-4pt}}
\\renewcommand\\labelitemi{$\\vcenter{\\hbox{\\tiny$\\bullet$}}$}
\\renewcommand\\labelitemii{$\\vcenter{\\hbox{\\tiny$\\bullet$}}$}
\\newcommand{\\resumeSubHeadingListStart}{\\begin{itemize}[leftmargin=0.0in, label={}]}
\\newcommand{\\resumeSubHeadingListEnd}{\\end{itemize}}
\\newcommand{\\resumeItemListStart}{\\begin{itemize}[itemsep=2pt, parsep=0pt, topsep=4pt, partopsep=0pt]}
\\newcommand{\\resumeItemListEnd}{\\end{itemize}\\vspace{-5pt}}

${opts.vault ? String.raw`
%% Master vault runs long-form across multiple pages, so the one-page
%% compression above is relaxed here for legibility.
\renewcommand{\resumeItem}[1]{\item\small{{#1 \vspace{3pt}}}}
\renewcommand{\resumeSubItem}[1]{\resumeItem{#1}\vspace{1pt}}
\renewcommand{\resumeSubheading}[4]{
  \vspace{6pt}\item
    \begin{tabular*}{1.0\textwidth}[t]{l@{\extracolsep{\fill}}r}
      \textbf{#1} & \textbf{\small #2} \\
      \multicolumn{2}{l}{\textit{\small#3}} \\
    \end{tabular*}\vspace{-2pt}
}
\renewcommand{\resumeProjectHeading}[2]{
    \vspace{6pt}\item
    \begin{tabular*}{1.001\textwidth}{l@{\extracolsep{\fill}}r}
      \small#1 & \textbf{\small #2}\\
    \end{tabular*}\vspace{-2pt}
}
\renewcommand{\resumeItemListStart}{\begin{itemize}[itemsep=6pt, parsep=0pt, topsep=6pt, partopsep=0pt]}
\renewcommand{\resumeItemListEnd}{\end{itemize}\vspace{4pt}}
\titlespacing*{\section}{0pt}{14pt}{7pt}
\setlength{\parskip}{2pt}
` : ''}
\\begin{document}

%%-----------HEADING-----------
{\\centering
    {\\Huge \\textbf{${name}}} \\\\ \\vspace{1pt}
    \\footnotesize ${escapeTex(phone)} $\\cdot$
    \\href{mailto:${email1}}{\\underline{${escapeTex(email1)}}} $\\cdot$
    \\href{mailto:${email2}}{\\underline{${escapeTex(email2)}}} $\\cdot$
    \\href{https://${linkedin}}{\\underline{${escapeTex(linkedin)}}} $\\cdot$
    \\href{https://${github}}{\\underline{${escapeTex(github)}}} $\\cdot$ ${escapeTex(location)}
    \\par}
`;

  // Education
  const edu = data.edu;
  const degreeText = edu.degree ? escapeTex(edu.degree.replace(/\|/g, '—').replace(/\s+/g, ' ')) : '';
  const cwLine = data.coursework.length > 0
    ? `\n    \\begin{itemize}[leftmargin=0.15in, label={}]\n      \\item\\small \\textbf{Relevant Coursework:} ${data.coursework.map(c => escapeTex(c)).join(', ')}\n    \\end{itemize}\\vspace{-5pt}`
    : '';
  const eduSec = `
%%-----------EDUCATION-----------
\\section{Education}
  \\resumeSubHeadingListStart
    \\resumeSubheading
      {${escapeTex(edu.school || 'University of Wisconsin-Madison')}}{${escapeTex(edu.date || 'Graduating May 2028')}}
      {${degreeText}}{}${cwLine}
  \\resumeSubHeadingListEnd
`;

  const cwSec = '';

  // Technologies
  const techRows = data.tech.map((t, i, arr) =>
    `     \\textbf{${escapeTex(t.category)}}{: ${escapeTex(t.items)}}${i < arr.length - 1 ? ' \\\\' : ''}`
  ).join('\n');
  const techSec = `
%%-----------TECHNOLOGIES-----------
\\section{Technical Skills}
 \\begin{itemize}[leftmargin=0.15in, label={}]
    \\small{\\item{
${techRows}
    }}
 \\end{itemize}\\vspace{-6pt}
`;

  // Experience
  const expEntries = data.experience.map((e, i, arr) => {
    const bullets = e.bullets.map(b => `        \\resumeItem{${mdToTex(b)}}`).join('\n');
    const prev = i > 0 ? arr[i - 1] : null;
    // Return stint at the same employer: drop the repeated company name and put the title inline with
    // the new date range, so both stints group under one company heading. Title, not company, because a
    // repeated company name reads as a duplicate entry while the title marks the stint boundary.
    const heading = prev && prev.company === e.company
      ? `    \\vspace{-2pt}\\item
    \\begin{tabular*}{1.0\\textwidth}[t]{l@{\\extracolsep{\\fill}}r}
      \\textit{\\small ${escapeTex(e.title)}} & \\textbf{\\small ${escapeTex(e.date)}} \\\\
    \\end{tabular*}\\vspace{-7pt}`
      : `    \\resumeSubheading
      {${escapeTex(e.company)}}{${escapeTex(e.date)}}
      {${escapeTex(e.title)}}{}`;
    return `${heading}
      \\resumeItemListStart
${bullets}
      \\resumeItemListEnd
`;
  }).join('\n');

  const expSec = expEntries ? `
%%-----------EXPERIENCE-----------
\\section{Experience}
  \\resumeSubHeadingListStart

${expEntries}
  \\resumeSubHeadingListEnd
` : '';

  // Projects
  const projEntries = data.projects.map(p => {
    const nameStr = `\\textbf{${escapeTex(p.name)}}`;
    const linkStr = (p.links || [])
      .map(l => ` $|$ \\href{${l.url}}{\\underline{${escapeTex(l.text)}}}`)
      .join('');
    const bullets = p.bullets.map(b => `            \\resumeItem{${mdToTex(b)}}`).join('\n');
    return `      \\resumeProjectHeading
          {${nameStr}${linkStr}}{${escapeTex(p.date)}}
          \\resumeItemListStart
${bullets}
          \\resumeItemListEnd
          \\vspace{-16pt}`;
  }).join('\n');

  const projSec = projEntries ? `
%%-----------PROJECTS-----------
\\section{Projects}
    \\vspace{-5pt}
    \\resumeSubHeadingListStart
${projEntries}
    \\vspace{17pt}
    \\resumeSubHeadingListEnd
` : '';

  // Leadership
  const ldEntries = data.leadership.map(l => {
    const bullets = l.bullets.map(b => `                \\resumeItem{${mdToTex(b)}}`).join('\n');
    if (!l.title) {
      // No title — single-row heading avoids empty tabular row gap
      return `        \\vspace{-2pt}\\item
    \\begin{tabular*}{1.0\\textwidth}[t]{l@{\\extracolsep{\\fill}}r}
      \\textbf{${escapeTex(l.org)}} & \\textbf{\\small ${escapeTex(l.date)}} \\\\
    \\end{tabular*}\\vspace{-7pt}
            \\resumeItemListStart
${bullets}
            \\resumeItemListEnd
`;
    }
    return `        \\resumeSubheading{${escapeTex(l.org)}}{${escapeTex(l.date)}}
          {${escapeTex(l.title)}}{}
            \\resumeItemListStart
${bullets}
            \\resumeItemListEnd
`;
  }).join('\n');

  const ldSec = ldEntries ? `
%%-----------LEADERSHIP-----------
\\section{Leadership}
    \\resumeSubHeadingListStart
${ldEntries}
    \\resumeSubHeadingListEnd
` : '';

  return header + eduSec + cwSec + techSec + expSec + projSec + ldSec + '\n\\end{document}\n';
}

// ── Main ─────────────────────────────────────────────────────────────────────
const argv = process.argv.slice(2);
const getArg = flag => { const i = argv.indexOf(flag); return i !== -1 ? argv[i + 1] : null; };
const noOverwrite = argv.includes('--no-overwrite');
const vaultMode = argv.includes('--vault');
const mdFlag  = getArg('--md');
const outFlag = getArg('--out');

// ── Single-file mode (JD pipeline) ──────────────────────────────────────────
if (mdFlag) {
  const mdPath  = require('path').resolve(mdFlag);
  const outDir  = outFlag ? require('path').resolve(outFlag) : OUTPUTS_DIR;
  const base    = require('path').basename(mdPath, '.md');
  const texPath = require('path').join(outDir, `${base}.tex`);
  if (!fs.existsSync(mdPath)) { console.error(`File not found: ${mdPath}`); process.exit(1); }
  fs.mkdirSync(outDir, { recursive: true });
  const raw = fs.readFileSync(mdPath, 'utf8');
  const { errors: errs, warnings: warns } = validate(raw, mdPath, { vault: vaultMode });
  if (warns.length) warns.forEach(w => console.warn(`  ⚠  ${w}`));
  if (errs.length)  { errs.forEach(e => console.error(`  ✗  ${e}`)); process.exit(1); }
  const data = parseDomainMd(raw);
  const tex  = generateLatex(data, base, { vault: vaultMode });
  fs.writeFileSync(texPath, tex, 'utf8');
  process.stdout.write(`  Compiling ${base}... `);
  execSync(`"${TECTONIC}" "${texPath}" --outdir "${outDir}"`, { stdio: 'pipe', timeout: 120000 });
  console.log('✓');
  process.exit(0);
}

// ── Domain mode ──────────────────────────────────────────────────────────────
const domains = argv.includes('--all') || argv.filter(a => !a.startsWith('--')).length === 0
  ? ALL_DOMAINS
  : argv.filter(a => !a.startsWith('--'));

fs.mkdirSync(OUTPUTS_DIR, { recursive: true });

let ok = 0, fail = 0;
for (const domain of domains) {
  const mdPath  = path.join(RESUMES_DIR, `Gogate_Akash_${domain}.md`);
  const texPath = path.join(OUTPUTS_DIR, `Gogate_Akash_${domain}.tex`);
  const label   = `Gogate_Akash_${domain}`;

  if (!fs.existsSync(mdPath)) {
    console.error(`  ✗  ${domain}: ${mdPath} not found`);
    fail++; continue;
  }

  try {
    const content = fs.readFileSync(mdPath, 'utf8');
    const { errors: errs, warnings: warns } = validate(content, mdPath);
    if (warns.length) warns.forEach(w => console.warn(`  ⚠  ${w}`));
    if (errs.length)  { errs.forEach(e => console.error(`  ✗  ${e}`)); fail++; continue; }
    const texExists = fs.existsSync(texPath);
    const texNewer  = texExists && fs.statSync(texPath).mtimeMs >= fs.statSync(mdPath).mtimeMs;
    if (noOverwrite && texNewer) {
      process.stdout.write(`  Compiling ${label} (tex protected)...`);
    } else {
      const data = parseDomainMd(content);
      const tex  = generateLatex(data, domain);
      fs.writeFileSync(texPath, tex, 'utf8');
      process.stdout.write(`  Compiling ${label}...`);
    }
    execSync(`"${TECTONIC}" "${texPath}" --outdir "${OUTPUTS_DIR}"`, {
      stdio: 'pipe',
      timeout: 120000,
    });
    console.log(' ✓');
    ok++;
  } catch (err) {
    console.error(` ✗  ${domain}: ${err.message.slice(0, 120)}`);
    fail++;
  }
}

console.log(`\nDone. ${ok} compiled, ${fail} failed.`);
