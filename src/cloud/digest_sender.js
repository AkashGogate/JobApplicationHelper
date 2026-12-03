const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../../.env') });
const nodemailer = require('nodemailer');
const supabase = require('./db');
const { buildTransporter, getDailySpend } = require('./budget');

async function sendDigest() {
  const { data: queueRows, error } = await supabase
    .from('digest_queue')
    .select(`
      job_id,
      jobs_tracker (
        company_clean, role_clean, track_focus,
        ats_baseline_score, source_origin, job_url, date_discovered
      )
    `)
    .eq('notified_status', false);

  if (error) throw error;
  if (!queueRows?.length) {
    console.log('[digest] No unnotified rows. Nothing to send.');
    return;
  }

  const jobs = queueRows.map(r => r.jobs_tracker);
  const dailySpend = await getDailySpend();
  const dateLabel = new Date().toLocaleDateString('en-US', {
    weekday: 'long', month: 'long', day: 'numeric', timeZone: 'America/Chicago',
  });

  const rows = jobs.map(j => `
    <tr>
      <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0">
        <a href="${j.job_url}" style="color:#3b82f6;text-decoration:none">${j.company_clean}</a>
      </td>
      <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0">${j.role_clean}</td>
      <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0">${j.track_focus ?? '—'}</td>
      <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;font-weight:bold;
                 color:${
                   j.ats_baseline_score >= 80 ? '#22c55e' :
                   j.ats_baseline_score >= 60 ? '#f59e0b' : '#ef4444'
                 }">${j.ats_baseline_score}%</td>
      <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;font-size:12px;color:#64748b">
        ${j.source_origin}
      </td>
    </tr>`).join('');

  const html = `<!DOCTYPE html>
<html><body style="font-family:system-ui,sans-serif;color:#1e293b;padding:24px;max-width:800px">
  <h2 style="border-bottom:2px solid #3b82f6;padding-bottom:8px;margin-top:0">
    AAE Digest — ${dateLabel}
  </h2>
  <p style="color:#64748b">${jobs.length} new listing(s) discovered.</p>
  <table style="border-collapse:collapse;width:100%">
    <thead>
      <tr style="background:#1e293b;color:#f1f5f9">
        <th style="padding:8px 12px;text-align:left">Company</th>
        <th style="padding:8px 12px;text-align:left">Role</th>
        <th style="padding:8px 12px;text-align:left">Track</th>
        <th style="padding:8px 12px;text-align:left">ATS</th>
        <th style="padding:8px 12px;text-align:left">Source</th>
      </tr>
    </thead>
    <tbody>${rows}</tbody>
  </table>
  <p style="margin-top:16px;font-size:12px;color:#64748b">
    Budget today: $${dailySpend.toFixed(4)} / $${process.env.DAILY_BUDGET_DOLLAR_CEILING}
  </p>
</body></html>`;

  await buildTransporter().sendMail({
    from:    process.env.GMAIL_SMTP_AUTHENTICATION_USER,
    to:      process.env.GMAIL_SMTP_AUTHENTICATION_USER,
    subject: `AAE Digest — ${jobs.length} new listing(s) | ${dateLabel}`,
    html,
  });

  const jobIds = queueRows.map(r => r.job_id);
  await supabase.from('digest_queue').update({ notified_status: true }).in('job_id', jobIds);
  console.log(`[digest] Sent ${jobs.length} listings, marked sent.`);
}

if (require.main === module) {
  sendDigest().catch(err => { console.error('[fatal]', err); process.exit(1); });
}

module.exports = { sendDigest };
