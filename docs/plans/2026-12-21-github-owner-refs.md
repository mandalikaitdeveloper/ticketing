# Plan: GitHub owner references

Date: 2026-12-21 · Branch: `docs/github-owner-refs` (flow §2.0) · Tier: Fast · Job: docs
Modules: `-`

## Brief

- Goal: the repository moved from `mikaeladityan/ticketing` to `mandalikaitdeveloper/ticketing` on GitHub (2026-12-21). Live docs still name the old owner, and `POLICY.md` still says the repository is private.
- Expected result: `POLICY.md`, `docs/prd/README.md`, and the module READMEs name `mandalikaitdeveloper/ticketing`. `POLICY.md` states the protection state checked on 2026-12-21.
- Non-goals: history records keep the old owner: plans, reviews, and QA reports (ledger commands, milestone links). GitHub redirects the old URLs. No branch protection or ruleset setup: only the owner account has admin access, and that is a separate decision.

## Design

- Live references (`git grep mikaeladityan/ticketing`): `POLICY.md:39`, `docs/prd/README.md:98-109` (milestones #1–#12), and the milestone link in 10 module READMEs (`docs/modules/{category,holiday,it-calendar,notification}/README.md`, `docs/modules/ticket/{README,assignment/README,automation/README,dashboard/README,summary/README,work/README}.md`).
- Change only the owner segment of each URL. Milestone numbers stay the same after a transfer.
- `POLICY.md:38-41`: the repository is public now. Host evidence (`gh api`, 2026-12-21): `dev`, `staging`, and `main` answer `protected=false`; `GET /rulesets` and `GET /rules/branches/main` answer `[]`. Protection is available on a public repository but not configured. Only the owner account `mandalikaitdeveloper` has admin access. The manual merge rule stays the binding control.
- `docs/plans/`, `docs/reviews/`, and `docs/qa/` stay unchanged (Non-goals).

## Tasks

| # | Track | Owner | Layer | Files | REQUIRED SKILL | Verification | Depends |
|---|---|---|---|---|---|---|---|
| T1 | docs | ARC | docs | `POLICY.md`, `docs/prd/README.md`, the 10 module READMEs above | none (`docs/conventions/writing-standard.md`; docs-only checks of `docs/conventions/testing-policy.md`) | `bun run check:workflow`; `git diff --check origin/dev..HEAD`; `git grep -n mikaeladityan/ticketing -- POLICY.md docs/prd docs/modules` prints one match, the move note at `POLICY.md:39` | – |
| T2 | docs | ARC | hand-off | – | none (hand-off) | DESIGN review (another model family) `APPROVED`; then the Finish of the Execution Context | T1 |

## Execution Context

- Plan approved: user, 2026-12-21 (Plan stop, flow §5)
- Execution mode: 1 (after the Plan stop; flow §5)
- Transport: inline. When the Main executor is not this session, hand the plan mini to that
  executor's session; it runs inline there. A plan mini never goes to the `orchestrator`
- Main executor: claude:claude-opus-5-5 (this session), user choice at the Plan stop
- Code reviewer: codex:gpt-6-luna, effort medium (user choice 2026-12-21; `POLICY.md` needs another model family, flow §2.0)
- Review cap: 2
- Finish: push + PR + CI check (user choice 2026-12-21)
- Team mode: team (`origin/dev`)
- Positions: SA=n/a; ARC=Mikael; BE=n/a; FE=n/a; QA=n/a

## Ledger

Format: `docs/ai-development-flow.md` §7. Each position adds a `self-review <code>` row before
its hand-off.

| Stage | Task | Agent:model | Commit in → out | Command | Exit | Evidence |
|---|---|---|---|---|---|---|
| T1 | T1 | claude:claude-opus-5-5 | 267c9e4 → 983b9d3 | `bun run check:workflow`; `git diff --check`; `git grep -n mikaeladityan/ticketing -- POLICY.md docs/prd docs/modules`; `gh api repos/mandalikaitdeveloper/ticketing/milestones/<1..12>` | 0; 0; 0; 0 | workflow-check 0 error; no whitespace error; one match left on purpose: the move note at `POLICY.md:39`; 12 milestones resolve under the new owner with the same titles |
| review DESIGN r1 | – | codex:gpt-6-luna medium | a3eeba7c | `codex exec -s read-only` | 0 | APPROVED, 1 low: F1 (T1 Verification expected no match; the move note at `POLICY.md:39` is one) accepted, fixed in 5217e9a8, no lesson (wording slip in the plan): `docs/reviews/2026-12-21-github-owner-refs-design-r1.md`. First launch failed with exit 1 (`refresh token was already used`: stale `CODEX_HOME` after an Orca account switch), no lesson (environment, not a repo rule) |
| review DESIGN r2 | – | codex:gpt-6-luna medium | 5217e9a8 | `codex exec -s read-only` (delta `a3eeba7c..5217e9a8`) | 0 | APPROVED, no findings: `docs/reviews/2026-12-21-github-owner-refs-design-r2.md` |
| hand-off | T2 | claude:claude-opus-5-5 | 5217e9a8 | push, PR into `dev`, `pr checks` | – | Finish per the Execution Context; merge by the user |

## Record

QA report: n/a — docs-only change, no endpoint, screen, or form

Lessons: none — no incident in this job
