# Plan: Frontend Definition of done runs verify-greps

Date: 2026-12-22 · Branch: `docs/dod-verify-greps` (flow §2.0) · Tier: Fast · Job: docs
Modules: `-`

## Brief

- Goal: the `AGENTS.md` frontend Definition of done omits `verify-greps.ts`, so a local final verify passed while CI failed (L225, PR #215).
- Expected result: the Definition of done lists the canonical greps with the `--include-ui` condition, as `frontend-verify` step 6 and CI do.
- Non-goals: the backend Definition of done, the verify-greps script, the fold of other lessons.

## Design

1. `AGENTS.md` → Definition of done (frontend): add `bun .agents/skills/frontend-verify/scripts/verify-greps.ts` after `build`, with the comment "canonical greps 6a–6i on added lines; add --include-ui when src/components/ui/** changed (L225)".
2. `docs/lessons/L225-final-verify-runs-verify-greps.md`: the Guard names the new `AGENTS.md` line; drop "none yet".
Source of the command and flag: `.agents/skills/frontend-verify/SKILL.md` step 6; CI: `.github/workflows/sop-gate.yml:212`.

## Tasks

| # | Track | Owner | Layer | Files | REQUIRED SKILL | Verification | Depends |
|---|---|---|---|---|---|---|---|
| T1 | T1 | claude:sonnet (subagent) | c2541b5a → 7443bf56 | Edit; rg verify-greps AGENTS.md; lessons.ts check | 0 | AGENTS.md:347 line present; lessons: ok; no lesson (incident already L225) |
| DESIGN r1 | – | codex:gpt-6-luna (medium) | 7443bf56 | codex exec -s read-only -c approval_policy=never | 0 | REVISE: F1 (medium), F2, F3 (low) accepted; docs/reviews/2026-12-22-dod-verify-greps-design-r1.md |
| T1 fix | T1 | claude:sonnet (subagent) | 7443bf56 → c5cffc82 | Edit; lessons.ts check | 0 | F1–F3 applied; lessons: ok |
| DESIGN r2 | – | codex:gpt-6-luna (medium) | c5cffc82 | codex exec -s read-only -c approval_policy=never | 0 | APPROVED, no findings; docs/reviews/2026-12-22-dod-verify-greps-design-r2.md |
| self-review QA | T2 | claude:opus | c5cffc82 | plan Design vs diff | 0 | both Design items present; no other file changed |
| T1 | docs | ARC | docs | `AGENTS.md`, `docs/lessons/L225-final-verify-runs-verify-greps.md` | `lessons-learned` | `rg -n "verify-greps" AGENTS.md` prints the Definition of done line; `bun .agents/skills/lessons-learned/scripts/lessons.ts check` ok | – |
| T2 | qa | QA | self-review | – | none (QA checklist: docs/qa/README.md) | DESIGN review by another model family on the final commit | T1 |
| T3 | qa | QA | hand-off | PR into `dev` | none (hand-off) | `ci-ok` green | T2 |

## Execution Context

- Plan approved: user, 2026-12-22 (Plan stop, flow §5)
- Execution mode: 1 (plan mini)
- Transport: inline
- Main executor: claude:sonnet (subagent of this session)
- Code reviewer: codex:gpt-6-luna medium (DESIGN review)
- Review cap: 2
- Finish: push + PR + CI check, merge on the user's go-ahead
- Team mode: team
- Positions: SA=n/a; ARC=mikaeladityan; BE=n/a; FE=n/a; QA=mikaeladityan

## Ledger

| Stage | Task | Agent:model | Commit in → out | Command | Exit | Evidence |
|---|---|---|---|---|---|---|

## Record

QA report: n/a — docs-only agent-doc change, no endpoint, screen, or form

Lessons: L225 (guard updated)
