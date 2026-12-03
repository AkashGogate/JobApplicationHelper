const path = require('path');
const fs   = require('fs');

const JD_DIR    = path.join(__dirname, 'outputs/jd');
const STATE_PATH = path.join(JD_DIR, 'state.json');
const ROSTER_PATH = path.join(JD_DIR, 'ROSTER.md');
const PURGE_DAYS = 7;

const ROTATION = [
  'Akash Gogate - Resume',
  'Akash Gogate Resume',
  'Gogate Akash Resume',
  'Gogate Akash - Resume',
  'Akash Gogate Resumé',
  'Gogate Akash - Resumé',
  'Akash Gogate - Resumé',
  'Gogate Akash Resumé',
];

function ensureDir() {
  fs.mkdirSync(JD_DIR, { recursive: true });
}

function loadState() {
  ensureDir();
  if (!fs.existsSync(STATE_PATH)) {
    const fresh = {
      index: 0,
      lastPurge: today(),
      slots: ROTATION.map(name => ({ name, company: null, role: null, generatedAt: null })),
    };
    fs.writeFileSync(STATE_PATH, JSON.stringify(fresh, null, 2));
    return fresh;
  }
  return JSON.parse(fs.readFileSync(STATE_PATH, 'utf8'));
}

function saveState(state) {
  ensureDir();
  fs.writeFileSync(STATE_PATH, JSON.stringify(state, null, 2));
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

function daysSince(dateStr) {
  return (Date.now() - new Date(dateStr).getTime()) / 86_400_000;
}

function purge(state) {
  for (const file of fs.readdirSync(JD_DIR)) {
    if (file.endsWith('.pdf')) fs.unlinkSync(path.join(JD_DIR, file));
  }
  state.index = 0;
  state.lastPurge = today();
  state.slots = ROTATION.map(name => ({ name, company: null, role: null, generatedAt: null }));
  console.log('  ♻  JD directory purged (weekly reset)');
  return state;
}

function writeRoster(state) {
  const rows = state.slots.map((s, i) => {
    const active = i === (state.index === 0 ? ROTATION.length - 1 : state.index - 1) ? ' ◀ last' : '';
    return `| ${i + 1} | \`${s.name}.pdf\` | ${s.company || '—'} | ${s.role || '—'} | ${s.generatedAt || '—'} |${active}`;
  });

  const md = [
    '# JD Resume Roster',
    `Last updated: ${today()} | Last purge: ${state.lastPurge} | Next slot: ${state.index + 1}`,
    '',
    '| # | Filename | Company | Role | Generated |',
    '|---|----------|---------|------|-----------|',
    ...rows,
  ].join('\n');

  fs.writeFileSync(ROSTER_PATH, md);
}

// Returns { outputPath, slotIndex, slotName } for the next slot.
// Triggers weekly purge automatically when due.
function claimSlot() {
  ensureDir();
  let state = loadState();
  if (daysSince(state.lastPurge) >= PURGE_DAYS) {
    state = purge(state);
    saveState(state); // persist purge so commit() reads correct lastPurge + index
  }
  const slot = state.slots[state.index];
  return {
    outputPath: path.join(JD_DIR, `${slot.name}.pdf`),
    slotIndex:  state.index,
    slotName:   slot.name,
  };
}

// Call after the PDF is confirmed written to outputPath.
function commit({ slotIndex, company, role }) {
  ensureDir();
  const state = loadState();
  state.slots[slotIndex].company     = company;
  state.slots[slotIndex].role        = role;
  state.slots[slotIndex].generatedAt = today();
  state.index = (slotIndex + 1) % ROTATION.length;
  saveState(state);
  writeRoster(state);
}

module.exports = { claimSlot, commit, ROTATION };
