# DESIGN review r1 — fold L211 into docs/team.md

Reviewed commit: `03ee481` (branch `docs/lessons-fold-2026-12-18`, base `origin/dev` `22578de`) · Reviewer: Codex CLI `gpt-6-luna`, effort medium, `codex exec -s read-only` (user choice, 2026-12-18) · 2026-12-18

Verdict: APPROVED. Findings: none.

Scope: `docs/team.md` → Position boundary item 6, `docs/lessons/README.md` (L211 row `folded → docs/team.md`), deleted `docs/lessons/L211-positions-check-uses-pr-author.md`. The user approved the fold table in the conversation.

Author verification: `lessons.ts check` ok. `bun test scripts` has 2 failures ("frontend CI suites cover every test exactly once, including JSX hooks"); the same 2 fail at `origin/dev`, so the fold did not cause them.

Candidate lessons: none.

## Raw reply

Verdict: APPROVED
Summary: [Certain] Item 6 preserves the L211 rule and cites the existing `check-positions.ts` flags and behavior. The fold keeps the index row and cites L211 in `docs/team.md`.

Findings:
- None.

Coverage: `/tmp/fold-l211-review/review-03ee481.diff` — full diff; `/tmp/fold-l211-review/L211-deleted.md` — original rule and guard; `/tmp/fold-l211/docs/team.md` lines 90–200 — Position boundary and Position guard; `/tmp/fold-l211/.agents/skills/lessons-learned/SKILL.md` fold steps 1–8; `/tmp/fold-l211/scripts/check-positions.ts` lines 1–140 and CLI flags — checked flags, `checkTeamFile`, and `checkPr`; `/tmp/fold-l211/POLICY.md` item 4 — checked QA report requirements; `docs/lessons/README.md` lines 4–7 and 233 — checked fold status and retained index row.

Limitations: No tests or gates run, as requested.

## Correction (2026-12-18)

The "Author verification" line above is wrong. The 2 `bun test scripts` failures came from a
worktree without `bun install`: `Cannot find package 'vitest'`. After `bun install`, `origin/dev`
passes 211 of 211. `dev` had no failing script test. Guard: L024 (`start-feature` step 2B).

The reviewed commit `03ee481` held only the deleted lesson file. The `docs/team.md` item 6 and the
folded index row stayed uncommitted, and the reviewer read them from the working tree. So this
approval covers text that `dev` did not receive. Branch `docs/worktree-install-before-tests` adds
both, and its own review covers them (L212).

