# Plan: ticket qa records

Date: 2026-12-21 · Branch: `docs/ticket-qa-records` (flow §2.0) · Tier: Fast · Job: docs
Modules: `-` (QA reports in `docs/qa/`, lessons)

## Brief

- Goal: `bun run team:queue --mine` lists the target-start and multi-assignee rows as waiting for QA. Their QA reports already pass, and both PRs are merged. Some findings fixed by #192, #194, and #195 still say `open`.
- Cause: `qaPassedWithSignOff` (`scripts/team-queue.ts`) refuses a sign-off with text after the date. Both reports end the `Result:` line with `, pending the user's end stop`.
- Expected result: QA 0 waiting; the three rows show as `qa-passed` with `Next: USER`. Each fixed finding names its commit.
- Non-goals: no PRD edit. `implemented` waits for the release (`docs/prd/README.md` → Status values). No code change.

## Tasks

| # | Track | Owner | Layer | Files | REQUIRED SKILL | Verification | Depends |
|---|---|---|---|---|---|---|---|
| T1 | docs | QA | docs | `docs/qa/2026-12-18-ticket-target-start.md` | none (QA checklist: docs/qa/README.md) | Bare `Result:` line; Q1 fixed in `17807d2`; end stop recorded; `team:queue` lists the row under USER | – |
| T2 | docs | QA | docs | `docs/qa/2026-12-18-ticket-multi-assignee.md` | none (QA checklist: docs/qa/README.md) | Bare `Result:` line; Q1, Q2 fixed in `17807d2`; Q4 fixed in `6d90415`; `team:queue` lists the row under USER | – |
| T3 | docs | QA | docs | `docs/qa/2026-12-18-ticket-software-types.md` | none (QA checklist: docs/qa/README.md) | Q2 fixed in `e94a476`; Q1 stays open (release condition); `git diff --check` | – |
| T4 | docs | QA | docs | `docs/lessons/`, `docs/qa/README.md` | `lessons-learned` | `lessons.ts check` passes | T1, T2 |

## Execution Context

- Plan approved: user, 2026-12-21 (Plan stop, flow §5)
- Execution mode: 1 (after the Plan stop; flow §5)
- Transport: inline
- Main executor: claude:claude-opus-5-5 (this session)
- Code reviewer: none (a `docs` job outside skills, agent docs, the flow, `docs/team.md`, `POLICY.md`, `.claude/`, `.gemini/`, and `scripts/`; flow §2.0)
- Review cap: –
- Finish: push + PR to `dev`
- Team mode: team
- Positions: SA=n/a; ARC=n/a; BE=n/a; FE=n/a; QA=Mikael

## Ledger

| Stage | Task | Agent:model | Commit in → out | Command | Exit | Evidence |
|---|---|---|---|---|---|---|
| execute | T1–T4 | claude:claude-opus-5-5 (QA Mikael) | `17807d2` → this commit | `bun run team:queue`; `lessons.ts check`; `git diff --check` | 0 | QA 0 waiting, USER 3 waiting (`qa-passed`); lessons ok |

Lessons: L216 — the sign-off suffix that hid the `qa-passed` rows.
