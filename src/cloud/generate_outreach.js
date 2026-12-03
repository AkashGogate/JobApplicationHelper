const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../../.env') });
const fs = require('fs');
const Anthropic = require('@anthropic-ai/sdk');
const supabase = require('./db');

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
const RESUME_PATH = path.join(__dirname, '../../vault/master_resume.md');

const SYSTEM_PROMPT = `You are the absolute core intelligence module of the Application Automation Engine (AAE).
Output formatting rule: When requested to return JSON, respond with raw, parseable JSON text structures.
Do not add markdown wrappers or greetings.`;

async function generateOutreach({ jobId, recipientName, recipientTitle, recipientProfileText = '', connectionContext }) {
  const masterResumeText = fs.readFileSync(RESUME_PATH, 'utf8');

  const { data: job, error } = await supabase
    .from('jobs_tracker')
    .select('company_clean, role_clean, role_description')
    .eq('id', jobId)
    .single();
  if (error || !job) throw new Error(`Job ${jobId} not found`);

  const response = await client.messages.create({
    model:       'claude-3-5-sonnet-20241022',
    max_tokens:  2048,
    temperature: 0.7,
    system:      SYSTEM_PROMPT,
    messages: [{ role: 'user', content:
`[CANDIDATE BACKGROUND]
----------------------------------------------------------------------
${masterResumeText}
----------------------------------------------------------------------
[TARGET ROLE CONTEXT]
----------------------------------------------------------------------
Company: ${job.company_clean}
Role: ${job.role_clean}
Description: ${job.role_description || 'Not available'}
----------------------------------------------------------------------
[RECIPIENT PROFESSIONAL PROFILE]
----------------------------------------------------------------------
Name: ${recipientName}
Title: ${recipientTitle || 'Not provided'}
Profile/Bio: ${recipientProfileText || 'Not provided'}
----------------------------------------------------------------------
[IDENTIFIED CONNECTION CONTEXT]
----------------------------------------------------------------------
${connectionContext}

[TASK SPECIFICATION]
Write a short, personalizable cold outreach email following this exact structure:

LINE 1 (Credibility hook): One sentence — who you are and why you are credible. Lead with
a quantifiable credential or real experience that earns the right to continue reading.
Reference a real internship, institution, or measurable outcome immediately.

LINE 2 (The mirror): Find one thing about ${recipientName} that almost no one else would
notice from casual profile browsing — a niche project, a brief stint at a lesser-known
company, a specific technical area, a geographic or institutional thread. Connect it directly
to the candidate's experience. Goal: recipient reads this and thinks "this person actually looked."

LINE 3-4 (Alignment, 1-2 sentences): Explain how the candidate's background applies to
${job.company_clean}'s current focus. Draw from the role description. Be specific — never
use phrases like "passionate about innovation."

LINE 5 (The ask): A small, specific, low-friction ask. Name a time window ("sometime next
week"). Never say "at your convenience."

[OUTPUT FORMAT]
Return a raw JSON object:
{
  "cold_email_subject": "under 60 chars — reference the connection, no clickbait",
  "cold_email_body": "150-200 words max, following the LINE 1-5 structure above",
  "linkedin_note": "under 300 chars — condensed version for LinkedIn connection request",
  "personalization_hooks": ["specific thing noticed about recipient", "connection point used"]
}`
    }],
  });

  const result = JSON.parse(response.content[0].text);

  await supabase.from('jobs_tracker').update({
    cold_email_subject:  result.cold_email_subject,
    cold_email_draft:    result.cold_email_body,
    linkedin_note_draft: result.linkedin_note,
  }).eq('id', jobId);

  return result;
}

// CLI usage: node generate_outreach.js --job-id <uuid> --recipient-name "Name" --recipient-title "Title" --connection "Context"
if (require.main === module) {
  const args = process.argv.slice(2);
  const get = flag => { const i = args.indexOf(flag); return i !== -1 ? args[i + 1] : null; };

  const jobId            = get('--job-id');
  const recipientName    = get('--recipient-name');
  const recipientTitle   = get('--recipient-title') || '';
  const connectionContext = get('--connection');

  if (!jobId || !recipientName || !connectionContext) {
    console.error('Usage: node generate_outreach.js --job-id <uuid> --recipient-name "Name" --recipient-title "Title" --connection "Context"');
    process.exit(1);
  }

  generateOutreach({ jobId, recipientName, recipientTitle, connectionContext })
    .then(r => console.log(JSON.stringify(r, null, 2)))
    .catch(err => { console.error(err); process.exit(1); });
}

module.exports = { generateOutreach };
