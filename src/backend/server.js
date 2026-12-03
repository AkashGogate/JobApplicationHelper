const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../../.env') });
const fs      = require('fs');
const express = require('express');
const Anthropic = require('@anthropic-ai/sdk');
const supabase  = require('../cloud/db');
const { generateDeterministicHash } = require('../cloud/generateHash');
const { checkBudget, setPendingBudgetReset, getDailySpend } = require('../cloud/budget');
const { runPhase1 }         = require('../cloud/phase1');
const { generateOutreach }  = require('../cloud/generate_outreach');
const { compilePdf }        = require('./pdf_compiler');

const RESUME_PATH = path.join(__dirname, '../../vault/master_resume.md');
const masterResumeText = fs.readFileSync(RESUME_PATH, 'utf8');
if (!masterResumeText) throw new Error('vault/master_resume.md missing — populate before starting server');

const app    = express();
const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

const INPUT_RATE  = 3.00  / 1_000_000;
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

// ── Middleware ────────────────────────────────────────────────────────────────
app.use(express.json());
app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});
app.use(express.static(path.join(__dirname, 'public')));

// ── Phase 2 prompt helpers ────────────────────────────────────────────────────
async function logCost(promptId, usage) {
  const cost = (usage.input_tokens * INPUT_RATE) + (usage.output_tokens * OUTPUT_RATE);
  await supabase.from('budget_log').insert({
    prompt_id: promptId, input_tokens: usage.input_tokens,
    output_tokens: usage.output_tokens, cost_usd: cost,
  });
}

async function runPrompt2(missingKeywords) {
  const r = await client.messages.create({
    model: 'claude-3-5-sonnet-20241022', max_tokens: 4096, temperature: 0.3,
    system: SYSTEM_PROMPT,
    messages: [{ role: 'user', content:
`[CANDIDATE MASTER RESUME SYSTEM VAULT TEXT]
----------------------------------------------------------------------
${masterResumeText}
----------------------------------------------------------------------
[IDENTIFIED MISSING SYSTEM TERMS ARRAYS]
----------------------------------------------------------------------
${JSON.stringify(missingKeywords)}
----------------------------------------------------------------------

[TASK SPECIFICATION]
Rewrite the project bullet points from the relevant domain resume track.
Integrate the identified missing keywords into the candidate's historical narratives.

[STRICT WRITING SAFEGUARDS]
1. Only incorporate a missing tool if the master resume text confirms the candidate has
   experience with a parallel technology.
2. Do not change, inflate, or invent any numeric metrics, percentage increases, or cost
   savings. Retain all existing metrics exactly as written.
3. Format optimization: Ensure the final output matches single-page constraints. If the
   text volume expands significantly, cleanly drop non-essential bullets.

[STRUCTURAL OUTLINE]
Wrap your finalized Markdown response inside matching delimiters:
<tailored_resume_source>
# [Candidate Name]
... Optimized Markdown Content ...
</tailored_resume_source>`
    }],
  });
  await logCost(2, r.usage);
  const match = r.content[0].text.match(/<tailored_resume_source>([\s\S]*?)<\/tailored_resume_source>/);
  if (!match) throw new Error('Prompt 2 returned no <tailored_resume_source> block');
  return match[1].trim();
}

async function runPrompt4(tailoredMarkdown) {
  const r = await client.messages.create({
    model: 'claude-3-5-sonnet-20241022', max_tokens: 1024, temperature: 0.5,
    system: SYSTEM_PROMPT,
    messages: [{ role: 'user', content:
`[PROPOSED RESUME MARKDOWN]
----------------------------------------------------------------------
${tailoredMarkdown}
----------------------------------------------------------------------

[TASK SPECIFICATION]
Simulate a cynical engineering manager scanning this resume for exactly 10 seconds.
Focus on checking for deep technical capability and clear project ownership.

[OUTPUT CONFIGURATION]
Provide an unvarnished bulleted breakdown of potential red flags, weak phrasing,
or structural vulnerabilities that could risk a rejection.`
    }],
  });
  await logCost(4, r.usage);
  return r.content[0].text;
}

async function runPrompt5(tailoredMarkdown) {
  const r = await client.messages.create({
    model: 'claude-3-5-sonnet-20241022', max_tokens: 1024, temperature: 0.2,
    system: SYSTEM_PROMPT,
    messages: [{ role: 'user', content:
`[PROPOSED RESUME MARKDOWN]
----------------------------------------------------------------------
${tailoredMarkdown}
----------------------------------------------------------------------

[TASK SPECIFICATION]
Simulate an internal recruiter parsing this profile on a 6-second timeline.
Check for baseline criteria compliance: graduation year alignment, authorization
parameters, and clear keyword matching tags.

[OUTPUT CONFIGURATION]
Return a strict assessment indicating if the application cleanly lands in the
interview pool or risks being filtered out by automated tracking mechanisms.`
    }],
  });
  await logCost(5, r.usage);
  return r.content[0].text;
}

// ── Routes ────────────────────────────────────────────────────────────────────
app.get('/api/health', (req, res) => {
  res.json({ ok: true, ts: new Date().toISOString() });
});

app.post('/api/mark-applied', async (req, res) => {
  const { job_id } = req.body;
  if (!job_id) return res.status(400).json({ error: 'job_id required' });
  const { error } = await supabase.from('jobs_tracker')
    .update({ current_status: 'APPLIED', date_applied: new Date().toISOString().slice(0, 10) })
    .eq('id', job_id);
  if (error) return res.status(500).json({ error: error.message });
  res.json({ ok: true });
});

app.get('/api/check-job', async (req, res) => {
  const { hash } = req.query;
  if (!hash) return res.json({ found: false });

  const budget = await checkBudget();
  if (!budget.underCeiling) return res.status(503).json({ error: 'BUDGET_CEILING_ACTIVE', found: false });

  const { data, error } = await supabase.from('jobs_tracker').select('*').eq('dedup_hash', hash).maybeSingle();
  if (error || !data) return res.json({ found: false });
  res.json({ found: true, job: data });
});

app.patch('/api/jobs/:id', async (req, res) => {
  const { error } = await supabase.from('jobs_tracker').update(req.body).eq('id', req.params.id);
  if (error) return res.status(500).json({ error: error.message });
  res.json({ ok: true });
});

app.get('/api/budget', async (req, res) => {
  const spent = await getDailySpend();
  res.json({ daily_spend_usd: spent, ceiling_usd: parseFloat(process.env.DAILY_BUDGET_DOLLAR_CEILING), date_utc: new Date().toISOString().slice(0, 10) });
});

app.get('/api/jobs', async (req, res) => {
  const { company, track, status } = req.query;
  let q = supabase.from('jobs_tracker')
    .select('id,company_clean,role_clean,track_focus,ats_baseline_score,source_origin,current_status,date_discovered,job_url');
  if (company) q = q.ilike('company_clean', `%${company}%`);
  if (track)   q = q.eq('track_focus', track.toUpperCase());
  if (status)  q = q.eq('current_status', status.toUpperCase());
  const { data, error } = await q.order('date_discovered', { ascending: false }).limit(200);
  if (error) return res.status(500).json({ error: error.message });
  res.json({ jobs: data, total: data.length });
});

app.post('/api/compile', async (req, res) => {
  const { job_id } = req.body;

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  const send = d => res.write(`data: ${JSON.stringify(d)}\n\n`);

  try {
    const budget = await checkBudget();
    if (!budget.underCeiling) {
      send({ phase: 'error', status: 'error', message: 'BUDGET_CEILING_ACTIVE — daily spend limit reached; compile aborted.' });
      return res.end();
    }

    const { data: job } = await supabase.from('jobs_tracker').select('*').eq('id', job_id).single();
    if (!job) throw new Error('Job not found');

    send({ phase: 'prompt2', status: 'running', message: 'Executing Prompt 2: Bullet Synthesis...' });
    const tailored = await runPrompt2(job.identified_gaps || []);

    send({ phase: 'prompt4', status: 'running', message: 'Executing Prompt 4: Manager Screen...' });
    await runPrompt4(tailored);

    send({ phase: 'prompt5', status: 'running', message: 'Executing Prompt 5: Recruiter Triage...' });
    await runPrompt5(tailored);

    send({ phase: 'puppeteer', status: 'running', message: 'Generating PDF output...' });
    const { outPath, filename } = await compilePdf({
      markdown: tailored,
      companyName: job.company_clean,
      roleTitle:   job.role_clean,
    });

    await supabase.from('jobs_tracker').update({ current_status: 'COMPILED' }).eq('id', job_id);
    send({ phase: 'complete', status: 'done', pdf_path: outPath, filename });
  } catch (err) {
    send({ phase: 'error', status: 'error', message: err.message });
  } finally {
    res.end();
  }
});

app.post('/api/ingest-manual', async (req, res) => {
  const { raw_text, job_url } = req.body;
  if (!raw_text || !job_url) return res.status(400).json({ error: 'raw_text and job_url required' });

  // Extract company from URL hostname, role from first non-empty line of raw_text
  const hostname   = new URL(job_url).hostname;
  const companyRaw = hostname.split('.')[0].replace(/-/g, ' ');
  const roleRaw    = raw_text.split('\n').map(l => l.trim()).find(l => l.length > 4 && l.length < 120) || 'Unknown Role';

  const hash = generateDeterministicHash(companyRaw, roleRaw);

  // Idempotent: return existing row if already tracked
  const { data: existing } = await supabase.from('jobs_tracker').select('*').eq('dedup_hash', hash).maybeSingle();
  if (existing) return res.json({ found: true, job: existing });

  const { data: row, error } = await supabase.from('jobs_tracker').insert({
    dedup_hash:       hash,
    company_raw:      companyRaw,
    company_clean:    companyRaw.toLowerCase().replace(/[^a-z0-9 ]/g, '').trim(),
    role_raw:         roleRaw,
    role_clean:       roleRaw.toLowerCase().replace(/[^a-z0-9 ]/g, '').trim(),
    job_url,
    source_origin:    'manual',
    role_description: raw_text,
    current_status:   'SCRAPED',
  }).select('*').single();
  if (error) return res.status(500).json({ error: error.message });

  const budget = await checkBudget();
  if (!budget.underCeiling) {
    await setPendingBudgetReset();
    return res.status(503).json({ error: 'BUDGET_CEILING_ACTIVE', job: row });
  }

  await runPhase1(row.id, raw_text, masterResumeText);
  const { data: enriched } = await supabase.from('jobs_tracker').select('*').eq('id', row.id).single();
  res.json({ found: true, job: enriched });
});

app.post('/api/generate-outreach', async (req, res) => {
  try {
    const result = await generateOutreach({
      jobId:               req.body.job_id,
      recipientName:       req.body.recipient_name,
      recipientTitle:      req.body.recipient_title || '',
      recipientProfileText: req.body.recipient_profile_text || '',
      connectionContext:   req.body.connection_context,
    });
    res.json({ ok: true, ...result });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/workspace', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'workspace.html'));
});

// ── Start ─────────────────────────────────────────────────────────────────────
const PORT = process.env.PORT || 3000;
app.listen(PORT, process.env.LOCAL_HOST_ADAPTER || '127.0.0.1', () => {
  console.log(`[AAE] Server running at http://127.0.0.1:${PORT}`);
  console.log(`[AAE] Workspace: http://127.0.0.1:${PORT}/workspace`);
});
