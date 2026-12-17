# Plan: sa-decisions-rbac-rows

Date: 2026-12-17 · Branch: `docs/sa-decisions-rbac-rows` (flow §2.0) · Tier: Fast · Job: docs
Modules: [auth](../modules/auth/README.md), [category](../modules/category/README.md), [department](../modules/department/README.md), [holiday](../modules/holiday/README.md), [it-calendar](../modules/it-calendar/README.md), [notification](../modules/notification/README.md), [rbac](../modules/rbac/README.md), [ticket](../modules/ticket/README.md) with `reply`, `assignment`, `work`, `summary`, `dashboard`

## Brief

- Goal: record four SA decisions, and correct the SA rows that still use the removed role model.
- Expected result: the `README.md` and `ui.md` rows agree with rbac BR1 to BR14 and with the four decisions.
- Non-goals: no code; no `api.md`, `data.md`, `flow.md`, `navigation.md`, ADR, or `SOP decisions` row (`ARC`); no edit of an answered Clarification.

## Design

Source: a read-only check of the SA docs against the backend at `main` `b4140f0`, on 2026-12-17.
The backend follows the approved rbac decisions. The rows below did not.

### Decisions (user, 2026-12-17, SA Epheyy)

| # | Question | Answer | Applied to | Effect on code |
|---|---|---|---|---|
| D1 | Who gets "Target missed" when people change after the target passed? | The new assignee gets one. A new IT Admin gets none for an old target | notification BR5, BR8, AC42, AC43, Q11 | `BE`: the job must fix the IT Admins at the first run of each target. The assignee part already works |
| D2 | Does a rejected ticket count in the first-response average? | Yes, when it holds a first response | dashboard BR8, AC17, AC27, Q10 | none |
| D3 | Does the row of "Masih bermasalah" hold the cleared time of resolve? | No. The earlier `resolved` row holds it | work BR27, Q9 | none |
| D4 | Does the sidebar entry "Dashboard" stay? | Only for a person whose home page is the greeting page | rbac BR12, AC24, Q5, `ui.md`; department and auth `ui.md` | `FE`: the entry shows to everyone today (`sidebar.config.ts`) |

### Rows of the removed role model

| Module | Rows | Now |
|---|---|---|
| ticket | BR13, BR27, AC2, AB4 | The key of the action decides. Eka also holds the Requester keys, so she creates a ticket (rbac BR7) |
| reply | BR1, AC2, AB10; `ui.md` Screens and matrix | An `is_system` account does not reply (rbac BR8). Eka gets 404 on the delete, not 403 |
| work | BR1, AC13 | Eka reads her own tickets with 200 |
| summary | AC9; `ui.md` Elements and matrix | Eka gets two counters |
| dashboard, category, holiday, it-calendar | BR1 (it-calendar also BR11); `ui.md` | The key of the route, not a derived role. The IT Staff reads the category options with `category:read` |
| department, auth | department BR3, BR14, BR15, actors; `ui.md` of both | An `is_system` account passes non-actor keys only. Its home page is the greeting. The page shows no role line |
| notification, assignment | BR4, BR10; `ui.md` | `ticket:assign` and `notification:read` |

## For other positions (no edit here)

- `BE`: D1, with a test for AC43. AC42 and AC27 need a test only.
- `FE`: D4, with the web test of AC24.
- `ARC`: `notification/flow.md` → Target job (D1). It also says `target_at <= now`; the code and ADR 0020 use `<`.
- `ARC`: `navigation.md` → Destinations (D4), `category/flow.md` (four rows with "derived role IT Admin"), `department/api.md` (the person item still lists `role`).
- `ARC`: `SOP decisions` rows of department, holiday, it-calendar, notification, and summary still name role keys.
- `ARC`: the queue route is `/ticket/assignment` in `assignment/ui.md` and `/ticket/assignments` in `rbac/ui.md` and `home-page.ts`.
- `SA`: sweep the remaining role wording (about 240 lines in 23 files) to keys. Until then, a note under the status line of each module file says: read "role" as "the keys that the person holds" (review r2, 2026-12-18).

## Tasks

| # | Track | Owner | Layer | Files | REQUIRED SKILL | Verification | Depends |
|---|---|---|---|---|---|---|---|
| T1 | docs | SA | module docs | The four decisions: `notification`, `ticket/dashboard`, `ticket/work`, `rbac`, `department`, `auth` | `module-documentation` | Each row re-read against its decision; links and table columns; `bun run check:positions` 0 errors | – |
| T2 | docs | SA | module docs | The rows of the role model in the modules above | `module-documentation` | As T1 | T1 |

## Execution Context

- Plan approved: user, 2026-12-17 (Plan stop: the user chose to open the PR after the report of the diff)
- Execution mode: 1 (after the Plan stop; flow §5)
- Transport: inline
- Main executor: claude:claude-opus-5-5 (SA holder Epheyy)
- Code reviewer: none (docs job outside the steering files, flow §2.0)
- Review cap: -
- Finish: push + PR (user, 2026-12-17)
- Team mode: team (`origin/main`)
- Positions: SA=Epheyy; ARC=n/a; BE=n/a; FE=n/a; QA=n/a

## Ledger

| Stage | Task | Agent:model | Commit in → out | Command | Exit | Evidence |
|---|---|---|---|---|---|---|
| EXECUTE | T1, T2 | claude:claude-opus-5-5 | `b4140f0` → the docs commit | self-review SA | – | 23 files. Each edited row was re-read against its decision and the code |
| VERIFY | all | claude:claude-opus-5-5 | same | `bun run check:positions` with `--pr-author Epheyy --actor Epheyy` on a temporary commit | 0 | 24 files, 0 errors |
| VERIFY | all | claude:claude-opus-5-5 | same | `bun run check:workflow` | 1 | `.claude/skills must be a symlink`: the Windows checkout of this PC |
| VERIFY | all | claude:claude-opus-5-5 | same | script: relative links, table columns, and duplicate IDs of the changed files | 1 | 2 broken links, both already on `main` (`summary/README.md`, `dashboard/README.md`). 0 new |

## Record

QA report: n/a — docs only

Lessons: none — the role rows are the known follow-up of rbac ASSUMPTION A5
