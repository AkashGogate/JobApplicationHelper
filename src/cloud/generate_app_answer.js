const path = require('path');
const { VOICE_RULES, BANNED_VOICE_WORDS, EVALUATIVE_ADJECTIVES } = require('../../RESUMES/voice_rules');
require('dotenv').config({ path: path.join(__dirname, '../../.env') });
const fs = require('fs');
const Anthropic = require('@anthropic-ai/sdk');

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
const VAULT_PATH = path.join(__dirname, '../../vault/master_resume.md');
const { CONTACT } = require('../../RESUMES/latex_contract');

// --- Question type classifier ---
const BEHAVIORAL_PATTERNS = [
  /tell me about a time/i, /describe a (situation|time|challenge)/i,
  /give me an example/i, /walk me through a time/i, /have you ever/i,
  /what did you do when/i, /how did you handle/i,
];
const TECHNICAL_PATTERNS = [
  /how would you design/i, /design a system/i, /walk me through (your|how you)/i,
  /explain (how|your approach|the architecture)/i, /what (is|are) (your|the) (approach|strategy|method)/i,
  /how do you (approach|think about|handle)/i,
];
const MOTIVATION_PATTERNS = [
  /why (do you want|are you interested|this (role|company|position))/i,
  /what (attracts|draws|excites) you/i, /why (us|our company|did you apply)/i,
  /what do you know about/i, /why (stripe|google|meta|amazon|openai|anthropic)/i,
];

function classifyQuestion(question) {
  if (BEHAVIORAL_PATTERNS.some(p => p.test(question))) return 'behavioral';
  if (TECHNICAL_PATTERNS.some(p => p.test(question)))  return 'technical';
  if (MOTIVATION_PATTERNS.some(p => p.test(question))) return 'motivation';
  return 'behavioral'; // safe default
}

// --- Framework instructions per question type ---
const FRAMEWORK_GUIDES = {
  behavioral: `
Answer as a story — not a formatted STAR checklist with headers.
Structure: brief situation context (1-2 sentences) → your specific ownership (1 sentence) →
what you actually did, naming tools and decisions (2-4 sentences) → the outcome with the metric (1-2 sentences).
The result should land with a specific number or verifiable outcome, not a vague summary.
If the question implies "what would you do differently," add one honest sentence of reflection at the end.`,

  technical: `
Lead with the architectural decision you made and WHY you made it — not background context.
Then walk through the implementation: what components, what tradeoffs you considered, why you ruled out alternatives.
End with the outcome: what shipped, what the metric was, what broke and how you fixed it.
Show reasoning, not just steps. A good technical answer makes the listener understand your mental model.`,

  motivation: `
Open with one genuine, specific connection between ${CONTACT.name.split(' ')[0]}'s background and this company or role.
Not "I'm passionate about AI" — something specific: a project you built that maps to what they do,
a technical area where your experience directly applies, a problem you've thought about that they're solving.
Then one sentence on the role fit. End with a genuine question or forward-looking statement — not a close.
Never say "I'm excited to," "I'd love to," "amazing opportunity," or "aligns with my passion."`,

  other: `
Answer directly and specifically. Use a concrete example from your experience.
Name the tools, the team context, the metric. Don't generalize when you can be specific.`,
};

const STYLE_RULES = `
${VOICE_RULES}

Application answer rules:
- Technical terms used naturally — don't over-explain basics ("Kafka's at-least-once delivery" is fine without a definition).
- Name specific systems: scVI/scANVI/scGen, not "deep learning models." Kafka+MongoDB, not "a data pipeline."
- Show the WHY behind decisions briefly: "I chose DuckDB over Postgres here because the queries were analytical and I needed sub-second in-process response — no network hop."
- NO fabricated metrics. Use only numbers present in the vault.
- Stay within the word limit ± 15 words.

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

The test: "Does the actual work described in the vault — tools, outcomes, scale, team context — legitimately support this framing?" If yes: use it. If unsure: use the most conservative accurate framing.`;

const BANNED_TERMS = `
BANNED (never appear in output):
trading, bloomberg, derivatives, sharpe ratio, monte carlo, market data, financial modeling,
epic, cerner, dicom, snomed, loinc, telehealth, remote monitoring, C2IMERA, OC2ELOT, TAK-media-ds

INTERNAL NAME SUBSTITUTIONS:
- TAK-media-ds → "TAK media distribution system"
- C2IMERA / OC2ELOT → "multi-service defense data platform"
- Cody / Sourcegraph → "developer tooling" or "knowledge graph infrastructure"
- Do NOT include TAK-media integration test coverage % on any answer.`;

function validateAnswer(answerText, wordLimit) {
  const violations = [];
  const words = answerText.trim().split(/\s+/);
  if (Math.abs(words.length - wordLimit) > 25) violations.push(`Word count ${words.length} — target ${wordLimit} ± 25`);
  if (/—| -- /.test(answerText)) violations.push('Em dash (— or --) detected');
  const lower = answerText.toLowerCase();
  for (const t of EVALUATIVE_ADJECTIVES) { if (lower.includes(t)) violations.push(`Evaluative adjective: "${t}"`);
  }
  for (const t of BANNED_VOICE_WORDS) { if (lower.includes(t)) violations.push(`Banned vocab: "${t}"`);
  }
  return violations;
}

async function generateAppAnswer({ question, company, role, wordLimit, jdText, experiences, format }) {
  const vault = fs.readFileSync(VAULT_PATH, 'utf8');

  const questionType = format === 'auto' || !format ? classifyQuestion(question) : format;
  const frameworkGuide = FRAMEWORK_GUIDES[questionType] || FRAMEWORK_GUIDES.other;

  const experienceFilter = experiences
    ? `\nFocus primarily on these experiences: ${experiences}. Draw on others only if directly relevant.`
    : '';

  const jdSection = jdText
    ? `\n[JOB DESCRIPTION EXCERPT]\n--------------------------------------\n${jdText}\n--------------------------------------\n`
    : '';

  const systemPrompt = `You are writing an application question answer for ${CONTACT.name}.
You have full access to his master resume vault.
${STYLE_RULES}
${BANNED_TERMS}
Output raw JSON only. No markdown wrappers, no preamble.`;

  const response = await client.messages.create({
    model: 'claude-opus-4-5',
    max_tokens: 2000,
    system: systemPrompt,
    messages: [{
      role: 'user',
      content:
`[MASTER VAULT — source of truth for all metrics and experience]
----------------------------------------------------------------------
${vault}
----------------------------------------------------------------------
${jdSection}
[TARGET JOB]
Company: ${company || 'not specified'}
Role: ${role || 'not specified'}
${experienceFilter}

[APPLICATION QUESTION]
"${question}"

[ANSWER PARAMETERS]
Question type (auto-detected): ${questionType}
Word limit: ${wordLimit} words ± 15
Framework to apply:
${frameworkGuide}

Write the answer in ${CONTACT.name.split(' ')[0]}'s voice as described in the style rules.
Use only metrics and specifics from the vault — no fabrication.
The answer should read like something he would actually say in an interview or type in an application field,
not like a polished PR statement.

SELF-CHECK before outputting:
1. No em dashes (— or --) anywhere
2. No evaluative adjective around a metric: impressive, significant, remarkable, major
3. None of these banned words: passionate about, leveraged, synergy, impactful, seamlessly, delve, robust, comprehensive, meticulous, nuanced, tapestry
4. Word count within ± 25 of ${wordLimit}
5. Vault-confirmed metrics only — no fabricated numbers

Return JSON:
{
  "answer": "...",
  "word_count": 0,
  "question_type": "${questionType}",
  "framework_used": "...",
  "experiences_drawn": ["brief label of each experience used"],
  "alt_experiences": ["other experiences that could also work here"]
}`,
    }],
  });

  const result = JSON.parse(response.content[0].text);
  result.word_count = result.answer.trim().split(/\s+/).length;

  const violations = validateAnswer(result.answer, wordLimit);
  if (violations.length > 0) {
    console.error(`  Answer: ${violations.length} violation(s) — running correction...`);
    violations.forEach(v => console.error(`    ! ${v}`));
    const correctionResponse = await client.messages.create({
      model: 'claude-haiku-4-5-20251001',
      max_tokens: 1500,
      messages: [{ role: 'user', content:
        `Fix these violations. Change ONLY what violates the rules — preserve all specific details, names, and metrics:\n\nViolations:\n${violations.map(v => '- ' + v).join('\n')}\n\nAnswer:\n${result.answer}`
      }],
    });
    result.answer = correctionResponse.content[0].text.trim();
    result.word_count = result.answer.trim().split(/\s+/).length;
    const remaining = validateAnswer(result.answer, wordLimit);
    if (remaining.length > 0) {
      console.error(`  ${remaining.length} violation(s) remain after correction (proceeding):`);
      remaining.forEach(v => console.error(`    ! ${v}`));
    } else {
      console.error('  All violations resolved.');
    }
  }

  return result;
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const get = flag => { const i = args.indexOf(flag); return i !== -1 ? args[i + 1] : null; };

  const question    = get('--question');
  const company     = get('--company') || '';
  const role        = get('--role') || '';
  const wordLimit   = parseInt(get('--word-limit') || '250', 10);
  const jdPath      = get('--jd');
  const experiences = get('--experiences') || '';
  const format      = get('--format') || 'auto';

  if (!question) {
    console.error([
      'Usage: node generate_app_answer.js \\',
      '  --question "Tell me about a time you..." \\',
      '  [--company "Stripe"] \\',
      '  [--role "Software Engineer Intern"] \\',
      '  [--word-limit 250] \\',
      '  [--jd path/to/jd.txt] \\',
      '  [--experiences "Leidos,Kendziorski"] \\',
      '  [--format auto|behavioral|technical|motivation]',
    ].join('\n'));
    process.exit(1);
  }

  const jdText = jdPath && fs.existsSync(jdPath) ? fs.readFileSync(jdPath, 'utf8') : '';

  generateAppAnswer({ question, company, role, wordLimit, jdText, experiences, format })
    .then(result => {
      console.log(JSON.stringify(result, null, 2));
      console.log(`\n--- ANSWER (${result.word_count} words) ---`);
      console.log(result.answer);

      const outDir = path.join(__dirname, '../../vault/outputs/app_answers');
      fs.mkdirSync(outDir, { recursive: true });
      const ts      = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      const slug    = question.toLowerCase().replace(/\s+/g, '_').replace(/[^a-z0-9_]/g, '').slice(0, 40);
      const outPath = path.join(outDir, `answer_${slug}_${ts}.json`);
      fs.writeFileSync(outPath, JSON.stringify(result, null, 2));
      console.error(`\nSaved → ${outPath}`);
    })
    .catch(err => { console.error(err.message); process.exit(1); });
}

module.exports = { generateAppAnswer };
