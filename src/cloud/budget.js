const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../../.env') });
const nodemailer = require('nodemailer');
const supabase = require('./db');

async function getDailySpend() {
  const today = new Date().toISOString().slice(0, 10);
  const { data, error } = await supabase
    .from('budget_log')
    .select('cost_usd')
    .eq('date_utc', today);
  if (error) throw error;
  return (data || []).reduce((sum, r) => sum + parseFloat(r.cost_usd), 0);
}

async function checkBudget() {
  const spent = await getDailySpend();
  const ceiling = parseFloat(process.env.DAILY_BUDGET_DOLLAR_CEILING || '1.50');
  return { underCeiling: spent < ceiling, spent, ceiling };
}

async function setPendingBudgetReset() {
  const { data, error } = await supabase
    .from('jobs_tracker')
    .update({ current_status: 'PENDING_BUDGET_RESET' })
    .eq('current_status', 'SCRAPED')
    .select('id');
  if (error) throw error;
  return data?.length || 0;
}

function buildTransporter() {
  return nodemailer.createTransport({
    host: 'smtp.gmail.com',
    port: 587,
    secure: false,
    auth: {
      user: process.env.GMAIL_SMTP_AUTHENTICATION_USER,
      pass: process.env.GMAIL_SMTP_AUTHENTICATION_PASS,
    },
  });
}

async function sendBudgetAlert(spent, affectedCount) {
  const ceiling = process.env.DAILY_BUDGET_DOLLAR_CEILING || '1.50';
  await buildTransporter().sendMail({
    from: process.env.GMAIL_SMTP_AUTHENTICATION_USER,
    to:   process.env.GMAIL_SMTP_AUTHENTICATION_USER,
    subject: `[AAE ALERT] Daily budget ceiling hit — $${ceiling} reached`,
    text: `AAE halted at $${spent.toFixed(4)} / $${ceiling}. ${affectedCount} rows moved to PENDING_BUDGET_RESET. Budget resets at 00:00 UTC — enrichment resumes automatically on next cron run.`,
  });
}

module.exports = { checkBudget, getDailySpend, setPendingBudgetReset, sendBudgetAlert, buildTransporter };
