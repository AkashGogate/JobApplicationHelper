#!/usr/bin/env node
/**
 * resume_rules.js — single source of truth for the rules that both the markdown
 * path (generate_latex.js) and the LaTeX path (latex_contract.js) enforce.
 *
 * generate_latex.js runs its main body at require-time, so it cannot be imported.
 * These constants are duplicated there; this module is the canonical copy for
 * every new consumer.
 */

'use strict';

const fs   = require('fs');
const path = require('path');

const RESUMES_DIR = __dirname;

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

const BANNED_EXEMPTIONS = {
  Infrastructure: [
    'fault-tolerant', 'idempotent', 'high-throughput', 'high throughput',
    'zero data loss', 'zero-loss', 'provider-agnostic', 'provider agnostic',
  ],
  LLM_Agents: ['provider-agnostic', 'provider agnostic'],
};

const ACTION_VERB_RE = /^(built|engineered|designed|developed|implemented|architected|trained|validated|deployed|created|reduced|increased|optimized|automated|led|managed|directed|founded|scaled|collaborated|generated|improved|produced|delivered|drove|achieved|established|launched|maintained|integrated|extracted|analyzed|tested|wrote|published|earned|served|taught|coached|expanded|applied|defined|directed|eliminated|extended|won|identified|computed|screened|cut|advanced|accelerated|saved|raised|outperformed)(?:\s|$)/i;

const ACTION_VERBS = ACTION_VERB_RE.source
  .replace(/^\^\(/, '')
  .replace(/\)\(\?:.*$/, '')
  .split('|');

// Domain bucket → DOMAIN_LANGUAGE_SPEC.md section number. Every bucket the JD
// classifier can emit must appear here or the domain rules silently fall back to
// SWE General, which is what happened to Infrastructure JDs before 2026-08-23.
const DOMAIN_SPEC_SECTION = {
  SWE_General:         'D1',
  AIML_Engineering:    'D2',
  CompBio_Industry:    'D3',
  CompBio_Research:    'D4',
  DataScience:         'D5',
  FinTech:             'D6',
  HealthTech_Industry: 'D7',
  HealthTech:          'D8',
  AIML_HealthTech:     'D9',
  General:             'D10',
  Infrastructure:      'D11',
  FullStack:           'D12',
  LLM_Agents:          'D11',
  Jump:                'D6',
};

function readSpec(file) {
  const p = path.join(RESUMES_DIR, file);
  return fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : '';
}

/**
 * Pull one "## §D<n> — Title" block out of DOMAIN_LANGUAGE_SPEC.md, plus the
 * Universal Structure preamble that applies to every domain.
 */
function domainSpecSection(bucket) {
  const spec = readSpec('DOMAIN_LANGUAGE_SPEC.md');
  if (!spec) return '';

  const universal = sliceSection(spec, /^## Universal Structure[^\n]*$/m);
  const key       = DOMAIN_SPEC_SECTION[bucket] || DOMAIN_SPEC_SECTION.SWE_General;
  const section   = sliceSection(spec, new RegExp('^## §' + key + ' —[^\\n]*$', 'm'));
  const antiPat   = sliceSection(spec, /^## Common Anti-Patterns[^\n]*$/m);

  return [universal, section, antiPat].filter(Boolean).join('\n\n');
}

/**
 * Pull the printed-bullet rules out of BULLET_FORMAT_SPEC.md. Only the sections
 * that govern rendered output are included — vault-bank rules (§2) and workflow
 * notes would only add tokens the formatter cannot act on.
 */
function bulletSpecSections() {
  const spec = readSpec('BULLET_FORMAT_SPEC.md');
  if (!spec) return '';

  const wanted = [
    /^## 1\. Domain \/ Job-Specific Resume Bullets[^\n]*$/m,
    /^## 6\. Line-Fill Rule[^\n]*$/m,
    /^## 7\. Leadership Section Format[^\n]*$/m,
    /^## 8\. Experience Section Format[^\n]*$/m,
    /^## 8\.1 Return Stints[^\n]*$/m,
    /^## §11 — Language and Buzzword Rules[^\n]*$/m,
  ];
  return wanted.map(re => sliceSection(spec, re)).filter(Boolean).join('\n\n');
}

// Returns the matched heading and everything up to the next heading of the same
// or higher level. Sub-headings (###) inside the block are kept.
function sliceSection(text, headingRe) {
  const m = text.match(headingRe);
  if (!m) return '';
  const start = m.index;
  const rest  = text.slice(start + m[0].length);
  const next  = rest.search(/^## /m);
  const body  = next === -1 ? rest : rest.slice(0, next);
  return (m[0] + body).replace(/\n{3,}/g, '\n\n').trimEnd();
}

function bannedFor(bucket) {
  const exempt = new Set(BANNED_EXEMPTIONS[bucket] || []);
  return BANNED.filter(t => !exempt.has(t));
}

module.exports = {
  BANNED,
  BANNED_EXEMPTIONS,
  ACTION_VERB_RE,
  ACTION_VERBS,
  DOMAIN_SPEC_SECTION,
  domainSpecSection,
  bulletSpecSections,
  bannedFor,
};
