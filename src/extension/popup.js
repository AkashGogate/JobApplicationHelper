const API = 'http://localhost:3000';
let currentJob = null;

// ── helpers ──────────────────────────────────────────────────────────────────
function showState(id) {
  document.querySelectorAll('.panel').forEach(p => p.classList.remove('active'));
  document.getElementById(id).classList.add('active');
}

function scoreClass(n) {
  return n >= 80 ? 'score-hi' : n >= 60 ? 'score-md' : 'score-lo';
}

function termLine(text, cls = 'info') {
  const t = document.getElementById('terminal');
  t.innerHTML += `<div class="${cls}">&gt; ${text}</div>`;
  t.scrollTop = t.scrollHeight;
}

async function copyText(text) {
  try { await navigator.clipboard.writeText(text); }
  catch (_) { document.execCommand('copy'); }
}

// ── tab switching ─────────────────────────────────────────────────────────────
document.querySelectorAll('.tab').forEach(tab => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    document.querySelectorAll('.tab-pane').forEach(p => p.classList.remove('active'));
    tab.classList.add('active');
    document.getElementById('tab-' + tab.dataset.tab).classList.add('active');
  });
});

// ── status select ─────────────────────────────────────────────────────────────
document.getElementById('status-select').addEventListener('change', async (e) => {
  if (!currentJob) return;
  await fetch(`${API}/api/jobs/${currentJob.id}`, {
    method: 'PATCH', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ current_status: e.target.value }),
  });
});

// ── manual ingest ──────────────────────────────────────────────────────────────
document.getElementById('btn-ingest').addEventListener('click', async () => {
  const statusEl = document.getElementById('ingest-status');
  const btn = document.getElementById('btn-ingest');
  btn.disabled = true;
  statusEl.textContent = 'Ingesting…';

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  try {
    const res = await fetch(`${API}/api/ingest-manual`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: tab.url, title: tab.title }),
    });
    const data = await res.json();
    if (data.error) throw new Error(data.error);
    statusEl.textContent = 'Ingested! Phase 1 running in background.';
    statusEl.style.color = '#22c55e';
  } catch (err) {
    statusEl.textContent = err.message;
    statusEl.style.color = '#ef4444';
    btn.disabled = false;
  }
});

// ── compile (SSE via fetch + ReadableStream, not EventSource — POST required) ──
document.getElementById('btn-compile').addEventListener('click', async () => {
  if (!currentJob) return;
  const btn = document.getElementById('btn-compile');
  const copyBtn = document.getElementById('btn-copy-pdf');
  btn.disabled = true;
  copyBtn.style.display = 'none';
  document.getElementById('terminal').innerHTML = '';
  termLine('Starting compile…');

  try {
    const res = await fetch(`${API}/api/compile`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ job_id: currentJob.id }),
    });

    const reader  = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer    = '';
    let pdfPath   = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const frames = buffer.split('\n\n');
      buffer = frames.pop(); // incomplete frame
      for (const frame of frames) {
        if (!frame.startsWith('data:')) continue;
        let ev;
        try { ev = JSON.parse(frame.slice(5).trim()); } catch { continue; }
        if (ev.status === 'error') { termLine(ev.message, 'err'); }
        else if (ev.phase === 'complete') {
          pdfPath = ev.pdf_path;
          termLine(`PDF ready: ${ev.pdf_path}`, 'ok');
          copyBtn.style.display = 'inline-block';
          copyBtn.onclick = () => copyText(pdfPath);
        } else { termLine(ev.message); }
      }
    }
  } catch (err) {
    termLine(err.message, 'err');
  } finally {
    btn.disabled = false;
  }
});

// ── outreach generation ────────────────────────────────────────────────────────
document.getElementById('btn-outreach').addEventListener('click', async () => {
  if (!currentJob) return;
  const btn = document.getElementById('btn-outreach');
  btn.disabled = true;
  btn.textContent = 'Generating…';

  const payload = {
    job_id: currentJob.id,
    recipient_name:    document.getElementById('out-name').value.trim(),
    recipient_title:   document.getElementById('out-title').value.trim(),
    connection_context: document.getElementById('out-context').value.trim(),
  };

  try {
    const res = await fetch(`${API}/api/generate-outreach`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (data.error) throw new Error(data.error);

    document.getElementById('out-subject').textContent  = data.cold_email_subject  || '';
    document.getElementById('out-email').textContent    = data.cold_email_draft    || '';
    document.getElementById('out-linkedin').textContent = data.linkedin_note_draft || '';
    document.getElementById('outreach-output').style.display = 'block';
  } catch (err) {
    document.getElementById('outreach-output').style.display = 'none';
    alert(err.message);
  } finally {
    btn.disabled = false;
    btn.textContent = 'Generate Cold Email';
  }
});

document.getElementById('btn-copy-subject').addEventListener('click',
  () => copyText(document.getElementById('out-subject').textContent));
document.getElementById('btn-copy-email').addEventListener('click',
  () => copyText(document.getElementById('out-email').textContent));
document.getElementById('btn-copy-li').addEventListener('click',
  () => copyText(document.getElementById('out-linkedin').textContent));

// ── populate DB-HIT state ──────────────────────────────────────────────────────
function populateHit(job) {
  currentJob = job;
  document.getElementById('hdr-company').textContent = job.company_clean  || '';
  document.getElementById('hdr-role').textContent    = job.role_clean     || '';

  const score = job.ats_baseline_score ?? 0;
  const el    = document.getElementById('ats-score');
  el.textContent = score + '%';
  el.className   = 'num ' + scoreClass(score);

  document.getElementById('meta-track').textContent  = job.track_focus     || '—';
  document.getElementById('meta-source').textContent = job.source_origin   || '—';
  const urlAnchor = document.getElementById('meta-url');
  urlAnchor.href  = job.job_url || '#';

  const statusSel = document.getElementById('status-select');
  statusSel.value = job.current_status || 'REVIEWING';

  const gapsList = document.getElementById('gaps-list');
  const gaps = Array.isArray(job.identified_gaps) ? job.identified_gaps : [];
  if (gaps.length) {
    gapsList.innerHTML = gaps.map(g =>
      `<li><span class="bullet">&#9679;</span>${g}</li>`).join('');
  } else {
    gapsList.innerHTML = '<li><span class="bullet" style="color:var(--green)">&#9679;</span>No gaps detected</li>';
  }

  showState('state-hit');
}

// ── init: read storage set by content.js → background.js ─────────────────────
chrome.storage.local.get(
  ['currentJob', 'currentHash', 'budgetHit', 'serverOffline'],
  ({ currentJob: job, currentHash: hash, budgetHit, serverOffline }) => {
    if (serverOffline)    { showState('state-offline'); return; }
    if (!job && !hash) {
      showState('state-offline');
      document.getElementById('state-offline').querySelector('.msg').textContent =
        'No ATS job page detected. Navigate to Greenhouse, Lever, Ashby, or Workday.';
      return;
    }
    if (budgetHit) { showState('state-budget'); return; }
    if (job)       { populateHit(job); }
    else           { showState('state-miss'); }
  },
);

// Also listen for real-time updates from content.js within the same popup session
chrome.runtime.onMessage.addListener((msg) => {
  if (msg.type === 'SERVER_OFFLINE') { showState('state-offline'); }
  if (msg.type === 'JOB_NOT_FOUND' && msg.budgetHit) { showState('state-budget'); }
  if (msg.type === 'JOB_NOT_FOUND') { showState('state-miss'); }
  if (msg.type === 'JOB_FOUND') { populateHit(msg.job); }
});
