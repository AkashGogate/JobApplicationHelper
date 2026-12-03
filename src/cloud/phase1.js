const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../../.env') });
const Anthropic = require('@anthropic-ai/sdk');
const supabase = require('./db');

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

const INPUT_RATE  = 3.00  / 1_000_000; // claude-3-5-sonnet-20241022
const OUTPUT_RATE = 15.00 / 1_000_000;

const SYSTEM_PROMPT = `You are the absolute core intelligence module of the Application Automation Engine (AAE).
Your operation is bound by strict execution safety rules:

1. Ground truth constraint: You must only extract, match, or transform data based on the
   explicit text payloads provided to you.

2. Under no circumstances will you invent historical data, work metrics, corporate timeline
   milestones, frameworks, or specific project outcomes.

3. If a tool requirement exists in a job description that cannot be verified in the user's
   resume, you must explicitly flag it as a missing keyword gap instead of inferring experience.

4. Output formatting rule: When requested to return JSON, respond with raw, parseable JSON
   text structures. Do not add markdown conversational wrappers like \`\`\`json ... \`\`\` or
   preface your text with greetings.`;

async function logCost(promptId, usage) {
  const cost = (usage.input_tokens * INPUT_RATE) + (usage.output_tokens * OUTPUT_RATE);
  await supabase.from('budget_log').insert({
    prompt_id:     promptId,
    input_tokens:  usage.input_tokens,
    output_tokens: usage.output_tokens,
    cost_usd:      cost,
  });
  return cost;
}

async function runPrompt1(jobDescription) {
  const response = await client.messages.create({
    model:       'claude-3-5-sonnet-20241022',
    max_tokens:  1024,
    temperature: 0.0,
    system:      SYSTEM_PROMPT,
    messages: [{ role: 'user', content:
`[TARGET JOB DESCRIPTION TEXT]
----------------------------------------------------------------------
${jobDescription}
----------------------------------------------------------------------

[TASK SPECIFICATION]
Isolate and extract all key technical competencies required for this role.

[STRUCTURAL SCHEMATIC]
Return a raw JSON payload matching this exact format:
{
  "tech_stack_required": ["list", "of", "explicit", "frameworks"],
  "experience_constraints": {
    "minimum_months_required": 0,
    "preferred_academic_year": "string_or_any"
  },
  "soft_skill_priorities": ["list", "of", "interpersonal", "focuses"],
  "domain_classification": "SWE" | "AI_ML" | "COMP_BIO" | "HEALTH_TECH"
}`
    }],
  });
  await logCost(1, response.usage);
  return JSON.parse(response.content[0].text);
}

async function runPrompt3(masterResumeText, extractedKeywords) {
  const response = await client.messages.create({
    model:       'claude-3-5-sonnet-20241022',
    max_tokens:  1024,
    temperature: 0.0,
    system:      SYSTEM_PROMPT,
    messages: [{ role: 'user', content:
`[CANDIDATE MASTER RESUME SYSTEM VAULT TEXT]
----------------------------------------------------------------------
${masterResumeText}
----------------------------------------------------------------------
[PREVIOUSLY EXTRACTED TARGET KEYWORDS JSON]
----------------------------------------------------------------------
${JSON.stringify(extractedKeywords)}
----------------------------------------------------------------------

[TASK SPECIFICATION]
Compare the candidate's master resume profile text against the target requirements array.
Identify missing skills and compute a strict matching score.

[STRUCTURAL SCHEMATIC]
Return a raw JSON payload matching this exact format:
{
  "ats_alignment_score": 85,
  "missing_keywords_found": ["term1", "term2"],
  "optimization_roadmap": "A clear, concise two-sentence tactical summary detailing which alternative projects should be pulled from the master repository to bridge these specific gaps."
}`
    }],
  });
  await logCost(3, response.usage);
  return JSON.parse(response.content[0].text);
}

async function runPhase1(jobId, description, masterResumeText) {
  try {
    const p1 = await runPrompt1(description);
    const p3 = await runPrompt3(masterResumeText, p1);

    await supabase.from('jobs_tracker').update({
      extracted_keywords:  p1,
      track_focus:         p1.domain_classification,
      ats_baseline_score:  p3.ats_alignment_score,
      identified_gaps:     p3.missing_keywords_found,
      optimization_roadmap: p3.optimization_roadmap,
    }).eq('id', jobId);

    // Idempotent queue entry
    await supabase.from('digest_queue')
      .upsert({ job_id: jobId }, { onConflict: 'job_id' });

    console.log(`[phase1] ${jobId}: score=${p3.ats_alignment_score} gaps=${p3.missing_keywords_found.length}`);
  } catch (err) {
    console.error(`[phase1 error] ${jobId}:`, err.message);
  }
}

module.exports = { runPhase1 };
