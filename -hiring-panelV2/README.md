<p align="center">
  <img src="assets/hero.svg" alt="/hiring-panel, a Claude skill for building and stress-testing resumes" width="100%">
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Claude-skill-D97757?style=for-the-badge&labelColor=1F1E1D" alt="Claude skill">
  <img src="https://img.shields.io/badge/reviewers-7-D97757?style=for-the-badge&labelColor=1F1E1D" alt="7 reviewers">
  <img src="https://img.shields.io/badge/real%20listings-10-D97757?style=for-the-badge&labelColor=1F1E1D" alt="10 real listings">
  <img src="https://img.shields.io/badge/license-MIT-F0EEE6?style=for-the-badge&labelColor=1F1E1D" alt="MIT license">
</p>

<p align="center"><b>Give it a role. It researches the market, builds the best resume your real experience allows, makes it fight its own variants, and then lets seven reviewers try to reject the winner.</b></p>

---

## The loop

<p align="center">
  <img src="assets/loop.png" alt="The six-step loop: research, build, vary, gauntlet, panel, rebuild" width="620">
</p>

| | Step | What happens |
|:-:|---|---|
| **01** | **Research** | Finds 10 real listings that are open right now for roles like yours, and pulls out the 25 most common terms and every hard knockout. |
| **02** | **Build** | Cuts the ideal one-page resume from your master resume, then scores it against all 10 listings as the baseline. |
| **03** | **Vary** | Builds 5 challengers, each from a different angle: keyword match, impact first, structure shift, identity shift and gap closer. |
| **04** | **Gauntlet** | Scores all 6 versions side by side on the same listings, with an automated screen, a hiring-manager call and a rank. A line your facts don't back scores that version **zero**. The most interviews wins, and a close call gets a hybrid. |
| **05** | **Panel** | Seven reviewers each read the winner alone and try to reject it. |
| **06** | **Rebuild** | Fixes every flagged line in the LaTeX source, asks you for any facts it's missing, and screens it again so you see the before and after. |

## The seven reviewers

| Reviewer | What they're looking for |
|---|---|
| 🤖 **Automated screen** | Can the text be parsed? Are the dates clear? Which of the posting's terms are missing? |
| 👔 **Hiring manager** | Interview or not, and what decided it in the first ten seconds. |
| 🛠️ **Team lead** | Could you do the job on day one? |
| ⚔️ **Rival applicant** | Where is your resume weaker than theirs? |
| 📈 **CEO** | What did you change, and by how much? |
| ⏱️ **Recruiter** | Gives it 30 seconds and reads only the top third. |
| 🤝 **Teammate** | Reads for how you work with other people. |

No reviewer sees another's notes. Their findings are merged into one list of mistakes, worst first, and each mistake comes with the line it's about.

## Results from a real run

> **116 / 140** simulated interviews for the winning variants, against **68 / 140** for the original resumes, across 7 resume versions tested on 20 real listings each.
>
> These are model-judged screens, not recruiter outcomes. Treat the result as a strong second opinion, not a guarantee.

## Quick start

```bash
# 1. Install the skill
git clone https://github.com/oliBrowne/-hiring-panelV2.git
cp -r -- -hiring-panelV2/hiring-panel ~/.claude/skills/

# 2. Run it in Claude Code
/hiring-panel "Electrical engineering intern, power electronics"
/hiring-panel path/to/job-posting.md
/hiring-panel path/to/resume.pdf --panel-only   # just the 7-reviewer review
```

You can also upload the `hiring-panel/` folder as a skill in Claude.

**What to give it**
- A **master resume**: everything you've ever done, any length. LaTeX with one file per section works best.
- A **facts sheet** (`FACTS.md`): what's true, and what must never be claimed. This is what the integrity check scores against.
- Optionally, a LaTeX **template** for every version to start from.

## Ground rules it enforces

- ✅ Every tailored resume fits on **one page**.
- ✅ The summary is **tailored to each posting**, with 1 to 2 proof points.
- ✅ Metrics stay **honest**, and qualifiers like "synthetic" stay attached to their numbers.
- ✅ Gaps that no true fact can close are **reported to you**, never covered over with wording.
- ✅ Postings are only ones it **actually fetched**. It never reconstructs one.

## Credit

Built on **[Alex Chen](https://chen.media)**'s original [/hiring-panel](https://github.com/alexyc9381/hiring-panel-skill) skill ([@nocodealex](https://chen.media)), which introduced the seven-reviewer panel. **[Oliver Browne](https://github.com/oliBrowne)** added the research, variant and gauntlet loop.

MIT licensed. See [LICENSE](LICENSE).
