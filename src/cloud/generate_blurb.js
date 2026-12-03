const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../../.env') });
const fs = require('fs');
const Anthropic = require('@anthropic-ai/sdk');

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
const VAULT_PATH = path.join(__dirname, '../../vault/master_resume.md');
const BLURBS_PATH = path.join(__dirname, '../../RESUMES/bio_blurbs.md');

const { CONTACT } = require('../../RESUMES/latex_contract');
const SYSTEM_PROMPT = `You generate bio blurbs for ${CONTACT.name}'s job application materials.
You have his master resume vault as source of truth for all metrics and experience details.
You also have his existing bio_blurbs.md as a style reference — match that voice exactly.

VOICE RULES (derived from existing blurbs):
- First person throughout. Present tense for current roles, past tense for completed.
- Start with what the role IS or what you BUILD, not a generic intro sentence.
- Metrics are stated matter-of-factly: "80 to 27 minutes" not "an impressive 300% improvement."
- Name the specific tools and systems (scVI/scANVI/scGen, not "deep learning models").
- Sentence variety — not everything semicolon-chained. Mix sentence lengths.
- Show the reasoning behind key architectural choices when relevant ("that's what makes the outputs auditable").
- Leadership blurbs: lead with the operational scale, not the title.
- Project blurbs: lead with what it does, then the interesting technical decision.
- NO filler: no "passionate about," "leveraged," "synergy," "impactful," "seamlessly," "excited to."
- NO fabricated metrics. Use only numbers present in the vault or the --context input.

THE STRETCH PRINCIPLE — derive, don't invent:
The goal is maximum legitimate representation of real work — not minimum.
Claim the full domain vocabulary the work genuinely supports, even if that exact phrase isn't in the vault.

LEGITIMATE stretches (always OK):
- Kafka+MongoDB with at-least-once delivery → "fault-tolerant distributed systems," "event-driven architecture" — direct derivations
- DataLoader batching on scRNA-seq pipeline → "ML infrastructure optimization," "computational genomics pipeline engineering"
- LLM-as-judge harness → "LLM evaluation methodology," "AI benchmarking infrastructure"
- Built under hard real-time operational constraints → "latency-sensitive systems," "deterministic algorithmic guarantees"
- Stratified k-fold cross-validation + p < 0.05 → "statistically rigorous ML evaluation"
- 10-person interdisciplinary lab spanning clinicians + computational biologists → "cross-functional collaboration"

NEVER cross these lines:
- Claiming tools not in the vault (AWS production, GCP, Azure unless vault says so)
- Inflating vague metrics ("hundreds of conflicts" → never "500+ conflicts" — exact number unknown)
- Escalating publication status (Nature Bioinformatics paper is targeting submission — not published)
- Claiming ownership not in the vault ("led the full system" when he contributed to components)
- Inventing outcomes (use only measured, vault-confirmed results)

The test: "Does the actual work described in the vault — tools, outcomes, scale, team context — legitimately support this framing?" If yes: use it. If unsure: use the most conservative accurate framing.

INTERNAL NAME RULES:
- TAK-media-ds → "TAK media distribution system"
- C2IMERA or OC2ELOT → "multi-service defense data platform"
- Cody / Sourcegraph → "developer tooling" or "knowledge graph infrastructure"
- Do NOT include coverage % for TAK-media integration tests on any blurb.

BANNED TERMS (never output):
trading, bloomberg, derivatives, sharpe ratio, monte carlo, market data, financial modeling,
epic, cerner, dicom, snomed, loinc, telehealth, remote monitoring, C2IMERA, OC2ELOT, TAK-media-ds

Output raw JSON only. No markdown wrappers, no preamble, no explanation.`;

const PLATFORM_TARGETS = {
  linkedin:  '2–5 sentences, 100–200 words. First person, metric-forward, present tense if current.',
  short:     'Exactly 1 sentence. Role + org + 1 differentiating metric or credential.',
  portfolio: '2–3 sentences, slightly conversational, still grounded in specific metrics.',
  all:       'All three: linkedin_blurb (2–5 sentences), short_bio (1 sentence), portfolio_paragraph (2–3 sentences).',
};

async function generateBlurb({ type, company, role, dates, platform, context }) {
  const vault = fs.readFileSync(VAULT_PATH, 'utf8');
  const existingBlurbs = fs.existsSync(BLURBS_PATH) ? fs.readFileSync(BLURBS_PATH, 'utf8') : '';

  const platformGuide = PLATFORM_TARGETS[platform] || PLATFORM_TARGETS.all;
  const isCurrent = !dates || dates.toLowerCase().includes('present');

  const response = await client.messages.create({
    model: 'claude-opus-4-5',
    max_tokens: 1500,
    system: SYSTEM_PROMPT,
    messages: [{
      role: 'user',
      content:
`[MASTER VAULT — source of truth for all metrics and experience]
----------------------------------------------------------------------
${vault}
----------------------------------------------------------------------

[EXISTING BLURBS — match this voice and specificity]
----------------------------------------------------------------------
${existingBlurbs.slice(0, 6000)}
----------------------------------------------------------------------

[GENERATE BLURB FOR]
Type: ${type}
Role: ${role}${company ? ` at ${company}` : ''}${dates ? ` (${dates})` : ''}
Current role: ${isCurrent ? 'yes — use present tense' : 'no — use past tense'}
Platform: ${platform} — ${platformGuide}
Additional context / raw notes: ${context || 'Use only what is in the vault above for this experience.'}

Pull metrics and specifics directly from the vault. Do not paraphrase loosely or fabricate.
Match the voice of the existing blurbs above — the way ${CONTACT.name.split(' ')[0]} writes, not generic bio style.

Return JSON:
{
  "linkedin_blurb": "...",
  "short_bio": "...",
  "portfolio_paragraph": "...",
  "draft_resume_bullets": ["Verb **metric** via tools in ≤20 words.", "..."],
  "keywords_detected": ["..."]
}`,
    }],
  });

  return JSON.parse(response.content[0].text);
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const get = flag => { const i = args.indexOf(flag); return i !== -1 ? args[i + 1] : null; };

  const type     = get('--type') || 'experience';
  const company  = get('--company') || '';
  const role     = get('--role');
  const dates    = get('--dates') || '';
  const platform = get('--platform') || 'all';
  const context  = get('--context') || '';

  if (!role) {
    console.error([
      'Usage: node generate_blurb.js \\',
      '  --role "Title" \\',
      '  [--company "Company"] \\',
      '  [--dates "May 2027 – Aug 2027"] \\',
      '  [--type experience|project|leadership] \\',
      '  [--platform linkedin|short|portfolio|all] \\',
      '  [--context "raw notes — tools, metrics, team size, what shipped"]',
    ].join('\n'));
    process.exit(1);
  }

  generateBlurb({ type, company, role, dates, platform, context })
    .then(result => {
      console.log(JSON.stringify(result, null, 2));

      const outDir = path.join(__dirname, '../../vault/outputs/blurbs');
      fs.mkdirSync(outDir, { recursive: true });
      const ts   = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      const slug = (company || role).toLowerCase().replace(/\s+/g, '_').replace(/[^a-z0-9_]/g, '');
      const outPath = path.join(outDir, `blurb_${slug}_${ts}.json`);
      fs.writeFileSync(outPath, JSON.stringify(result, null, 2));
      console.error(`\nSaved → ${outPath}`);
    })
    .catch(err => { console.error(err.message); process.exit(1); });
}

module.exports = { generateBlurb };
