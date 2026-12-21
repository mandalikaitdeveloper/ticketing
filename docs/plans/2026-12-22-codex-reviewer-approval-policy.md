# Plan: Codex reviewer approval policy

Date: 2026-12-22 · Branch: `docs/codex-reviewer-approval-policy` (flow §2.0) · Tier: Fast · Job: docs
Modules: `-`

## Brief

- Goal: the Codex reviewer command in the skills lacks `-c approval_policy=never`, so a reviewer can end BLOCKED (L221).
- Expected result: every Codex reviewer command in the skills carries the flag, with a 2026-12-22 probe row as its evidence.
- Non-goals: the Codex worker row, other agents' rows, the fold of other lessons.

## Design

1. `orchestrator/references/transports.md` §2 reviewer row: add `-c approval_policy=never`; status cites the probe below.
2. Same file, the resume line of "Follow-up in the same session": add the same flag.
3. Same file, the probe table: add the 2026-12-22 Codex 0.179.0 reviewer row.
4. `.agents/prompt-review.md` rule 2: the Codex form gets the flag.
5. `docs/lessons/L221-*.md` and its index row: narrow the rule to what the probe showed, and point the guard at the transports row.

Probe (observed 2026-12-22, codex-cli 0.179.0, gpt-6-luna, effort low, main checkout): spec `/tmp/codex-probe/spec.md` runs `sed -n 1,3p package.json`, then `touch <repo>/.codex-probe-file`.
- Without the flag: the read ran; the touch got `Operation not permitted`; the log warned that `codex exec` "immediately rejects approval requests it receives" (`approval: on-request`).
- With the flag: the read ran; the touch got "Command denied by sandbox" (`approval: never`). No file left in either run.
Reproduce: `codex exec -s read-only [-c approval_policy=never] -C "$PWD" -m gpt-6-luna -o OUT - < /tmp/codex-probe/spec.md`.

## Tasks

| # | Track | Owner | Layer | Files | REQUIRED SKILL | Verification | Depends |
|---|---|---|---|---|---|---|---|
| T1 | docs | ARC | docs | `.agents/skills/orchestrator/references/transports.md`, `.agents/prompt-review.md`, `docs/lessons/L221-codex-reviewer-approval-policy-never.md`, `docs/lessons/README.md` | `lessons-learned` | `rg -n "codex exec -s read-only\|sandbox_mode=\"read-only\"" .agents \| rg -v approval_policy` prints nothing; `bun .agents/skills/lessons-learned/scripts/lessons.ts check` ok | – |
| T2 | qa | QA | self-review | – | none (QA checklist: docs/qa/README.md) | DESIGN review by another model family on the final commit | T1 |
| T3 | qa | QA | hand-off | PR into `dev` | none (hand-off) | `ci-ok` green | T2 |

## Execution Context

- Plan approved: user, 2026-12-22 (Plan stop, flow §5)
- Execution mode: 1 (after the Plan stop; flow §5)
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
| T1 | T1 | claude:sonnet (subagent) | 87510f3f → a7244ece | Edit; rg grep; lessons.ts check | 0 | grep prints nothing; lessons: ok; no lesson (incident already L221) |
| DESIGN r1 | – | codex:gpt-6-luna (medium) | a7244ece | codex exec -s read-only -c approval_policy=never | 0 | REVISE: F1 (medium), F2 (low) accepted; F3 (low) rejected with evidence; docs/reviews/2026-12-22-codex-reviewer-approval-policy-design-r1.md |
| T1 fix | T1 | claude:sonnet (subagent) | a7244ece → 26ce7945 | Edit; rg grep; lessons.ts check | 0 | F1, F2 applied; lessons: ok |
| DESIGN r2 | – | codex:gpt-6-luna (medium) | 26ce7945 | codex exec -s read-only -c approval_policy=never | 0 | APPROVED, no findings; docs/reviews/2026-12-22-codex-reviewer-approval-policy-design-r2.md |
| self-review QA | T2 | claude:opus | 26ce7945 | plan Design vs diff; probe logs | 0 | every Design item present; no other file changed |

## Record

QA report: n/a — docs-only skill change, no endpoint, screen, or form

Lessons: L221 (updated)
