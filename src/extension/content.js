// Normalization pipeline — must exactly mirror src/cloud/generateHash.js
// Uses SparkMD5 (loaded before this file via manifest.json js array)
function buildHash(rawCompany, rawRole) {
  let c = rawCompany.toLowerCase();
  c = c.replace(/[.,\-_()\//]/g, ' ');
  c = c.replace(/\b(co|inc|llc|corp|corporation|ltd|limited|labs|technologies|systems|software|solutions)\b/g, '');
  c = c.replace(/\s+/g, '').trim();

  let r = rawRole.toLowerCase();
  r = r.replace(/[.,\-_()\//]/g, ' ');
  r = r.replace(/\b(swe|software engineer|software developer|programmer|fullstack developer|backend engineer|frontend engineer)\b/g, 'software_engineer');
  r = r.replace(/\b(ml|machine learning|deep learning|computer vision|nlp|ai engineer|artificial intelligence)\b/g, 'machine_learning');
  r = r.replace(/\b(compbio|computational biology|bioinformatics|genomics|algorithmic genomics)\b/g, 'computational_biology');
  r = r.replace(/\b(healthtech|digital health|clinical software|biomedical engineer)\b/g, 'health_tech');
  r = r.replace(/\b(intern|internship|co-op|coop|summer|undergrad|graduate|2027|2026|university)\b/g, '');
  r = r.replace(/\s+/g, '').trim();

  return SparkMD5.hash(`${c}:${r}`);
}

function extractJobFromPage() {
  const title = document.title;
  const host  = window.location.hostname;
  const path  = window.location.pathname;
  let company = '', role = '';

  if (host.includes('greenhouse.io')) {
    const m = title.match(/^(.+?) at (.+?) \| Greenhouse/i);
    if (m) { role = m[1].trim(); company = m[2].trim(); }
  } else if (host.includes('lever.co')) {
    const m = title.match(/^(.+?) - (.+)$/);
    if (m) { role = m[1].trim(); company = m[2].trim(); }
    if (!company) company = path.split('/')[1] || '';
  } else if (host.includes('ashbyhq.com')) {
    const m = title.match(/^(.+?) \| (.+)$/);
    if (m) { role = m[1].trim(); company = m[2].trim(); }
    if (!company) company = host.split('.')[0];
  } else if (host.includes('myworkdayjobs.com')) {
    const m = title.match(/^(.+?) \| (.+?)( Careers| Jobs)?$/i);
    if (m) { role = m[1].trim(); company = m[2].trim(); }
    if (!company) company = host.split('.')[0];
  }

  if (!role)    role    = document.querySelector('h1')?.textContent?.trim() || '';
  if (!company) company = host.split('.')[0];
  return { company, role };
}

(async () => {
  const { company, role } = extractJobFromPage();
  if (!company || !role) return;

  const hash = buildHash(company, role);

  try {
    const res  = await fetch(`http://localhost:3000/api/check-job?hash=${hash}`);
    const data = await res.json();

    if (data.error === 'BUDGET_CEILING_ACTIVE') {
      chrome.runtime.sendMessage({ type: 'JOB_NOT_FOUND', hash, budgetHit: true });
      return;
    }

    if (data.found) {
      chrome.runtime.sendMessage({ type: 'JOB_FOUND', hash, job: data.job });
      // Auto-mark as REVIEWING
      fetch(`http://localhost:3000/api/jobs/${data.job.id}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ current_status: 'REVIEWING' }),
      });
    } else {
      chrome.runtime.sendMessage({ type: 'JOB_NOT_FOUND', hash });
    }
  } catch (_) {
    // Server offline
    chrome.runtime.sendMessage({ type: 'SERVER_OFFLINE' });
  }
})()
