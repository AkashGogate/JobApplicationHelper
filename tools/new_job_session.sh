#!/bin/bash
# Scaffold a per-job-application scratch dir for a new Claude Code session.
# Usage: bash tools/new_job_session.sh "<Company>" "<Role>"
#
# Mirrors the old terminal-tab-per-job habit: each job app gets its own
# session-scoped folder for the JD + notes, kept out of vault/ (user-authored
# master data) and out of git (job_sessions/ is gitignored).

COMPANY="$1"
ROLE="$2"

if [ -z "$COMPANY" ] || [ -z "$ROLE" ]; then
  echo "Usage: new_job_session.sh \"<Company>\" \"<Role>\"" >&2
  exit 1
fi

slugify() {
  echo "$1" | tr '[:upper:]' '[:lower:]' | tr -cs 'a-z0-9' '_' | sed 's/^_//;s/_$//'
}

DATE=$(date +%Y-%m-%d)
SLUG="${DATE}_$(slugify "$COMPANY")_$(slugify "$ROLE")"
DIR="job_sessions/${SLUG}"

if [ -d "$DIR" ]; then
  echo "Already exists: $DIR" >&2
  exit 1
fi

mkdir -p "$DIR"

cat > "$DIR/jd.txt" <<'EOF'
[paste the job description here]
EOF

cat > "$DIR/notes.md" <<EOF
# ${COMPANY} - ${ROLE}

- Date opened: ${DATE}
- JD file: jd.txt
- Status: not applied

## Contacts
(recruiter / referral / connect requests go here)

## Best-Fit Result
(jd_ats.py scores + hiring-panel verdict go here)

## Outreach Drafted
(connect requests / cold emails go here, unsent until confirmed)
EOF

echo "Created: $DIR"
echo "Next: open a new Claude Code session, paste jd.txt contents there, point it at this folder for notes."
