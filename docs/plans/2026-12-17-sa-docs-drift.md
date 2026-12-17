# Plan: sa-docs-drift

Date: 2026-12-17 · Branch: `docs/sa-docs-drift` (flow §2.0) · Tier: Fast · Job: docs
Modules: [auth](../modules/auth/README.md), [category](../modules/category/README.md), [department](../modules/department/README.md), [holiday](../modules/holiday/README.md), [it-calendar](../modules/it-calendar/README.md), [notification](../modules/notification/README.md), [ticket](../modules/ticket/README.md) with `reply`, `assignment`, `work`, `automation`, `summary`, `dashboard`

## Brief

- Goal: the SA files of the milestones state rules that a later approved decision replaced. BE, FE, and QA work from these files.
- Expected result: each BR, AC, AB, permission row, and UI element row in the SA files agrees with the latest approved decision.
- Non-goals: no code; no `api.md`, `data.md`, `flow.md`, ADR, Postman, or status cell (`ARC`); no new product rule; no edit of an answered Clarification.

## Design

Source: read-only audit of 2026-12-17 at `main` `3ff6b46`, docs against code.
Root cause: each slice lists its edits to older docs in "Delta to module-level docs". Nobody applied them, because the records step waits for the FE merge. The BE is already merged.
Approach: apply the README and `ui.md` part of these tables now. `ARC` keeps the other files for the records step (#64, #66, #68, #69, #76 to #79, #82, #86, #90).
The source of truth is the approved decision, not the code (user, 2026-12-17: the docs are the source for the BE). Code that breaks a decided rule is a `BE` task, not a docs edit.
When two docs disagree, the later user decision wins. A replaced rule keeps its ID and names the rule that replaces it.
The work does not wait for the FE (user, 2026-12-17). The branch starts from `main` `fc77771`, which holds PR #140 and PR #141. PR #141 changed the text of the drop notification, so T2 also corrects `automation/ui.md` → Bell panel.

## Findings

Column V: `wrong` = the code refuses or contradicts it. `stale` = true for its slice only. `conflict` = two docs disagree.

### Milestones of V1

The column "Merged behavior" is the audit result. Each edited row cites its decision in the module file.

| # | Milestone | File and rule | V | The doc says | Merged behavior |
|---|---|---|---|---|---|
| 1 | reply | `reply/README.md` BR1, AC2, AB10 | wrong | Only the Requester replies | The assigned IT Staff and the IT Admin also reply. The delete stays with the Requester |
| 2 | reply | `reply/README.md` BR4, AC8, AB11, Scope; `reply/ui.md` | wrong | A reply needs status `new` | `new`, `in_progress`, and `waiting_requester` |
| 3 | reply | `reply/README.md` BR5 | wrong | A reply never changes the status | The answer of the Requester moves `waiting_requester` to `in_progress` and shifts the target |
| 4 | reply | `reply/README.md` BR8, BR18, BR23, AC36; `reply/ui.md` matrix | wrong | The IT roles get 403 on the thread and the files | The IT Staff reads assigned tickets. The IT Admin reads all |
| 5 | reply | `reply/README.md` BR25 | wrong | The Requester deletes any own reply | Only a plain reply. An explanation gives 409 (S6 BR17) |
| 6 | reply | `reply/README.md` AB3 | wrong | A false declared type is refused | The declared type is not read. A false extension is refused |
| 7 | reply | `reply/README.md` QA scope line, C4, C13; `reply/ui.md` thread row | stale | AC1 to AC66, BR1 to BR30; sender is always "Pemohon" | AC67, AC68, and BR31 exist. Three sender roles and four kinds |
| 8 | request | `ticket/README.md` BR19, BR22, BR28, Outcome, Scope; `ticket/ui.md` | wrong | Edit and cancel while `new` | Also needs no assignee (S5 BR17) |
| 9 | request | `ticket/README.md` BR13, AC23, AB4, actors; `ticket/ui.md` matrix | wrong | The IT roles get 403 on open | The IT Admin opens all. The IT Staff opens assigned tickets, else 404 |
| 10 | request | `ticket/README.md` BR14, AC26; `ticket/ui.md`; `reply/README.md` BR11 | wrong | Latest change first | `waiting_requester` first, then latest change (S6 BR29) |
| 11 | request | `ticket/README.md` BR5, SOP row; `ticket/ui.md` | stale | JSON, four fields, 32 KiB | Multipart with up to 3 files, 16 MiB on create |
| 12 | request | `ticket/README.md` BR16, BR23 | stale | Three history types; each row has an actor | 19 types. The actor is empty for the system |
| 13 | assignment | `assignment/README.md` BR8 and SOP row | wrong | The server never recomputes the target | The answer of the Requester shifts it (S6 BR13) |
| 14 | assignment | `assignment/README.md` BR6 | wrong | Only the IT Admin sets the priority | The waiting job can lower it (S10 BR5) |
| 15 | assignment | `assignment/README.md` BR9, BR17, AB18, actors; `assignment/ui.md` | stale | No holiday list; no reply channel; IT Staff gets 403 | Holidays count. Replies work. The IT Staff opens assigned tickets |
| 16 | work-close | `work/README.md` BR24 | wrong | A closed ticket shows "Lewat target" | A ticket closed without a response shows no mark |
| 17 | work-close | `work/README.md` BR14, weak point 4, AB12, Non-goals, SOP row | stale | Only the answer clears the wait; no exit in V1 | T15 also clears it. The drop and T15 are merged |
| 18 | work-close | `work/ui.md` close button rows | conflict | The web compares `close_allowed_at` with its clock | The server sends `close_open`. The web compares no time (S10 BR24) |
| 19 | work-close | `work/ui.md` next-actor message | conflict | Text of S6 A6 | Text of S10 BR17, and `close_reason` |
| 20 | roles-department | `department/ui.md` input | wrong | Display name maximum 100 | 200 in the contract and the database |
| 21 | roles-department | `department/README.md` BR16, actors, BR18, BR19, AC27, AC28; `department/ui.md` home row | stale | A Requester reads nothing about other persons; no category write | The calendar gives the IT Staff names. S8 writes categories |
| 22 | roles-department | `auth/README.md` and `auth/ui.md` actors, home page, matrix | conflict | `is_system` passes every check; `/` is the greeting page; no local role | `is_system` is IT Admin only. Each role has its own home page. A person without a role gets Akses Ditolak (S1 BR3) |
| 23 | dashboard | `summary/README.md` Non-goals | conflict | The greeting page stays | Each role goes to its own home page |

### Milestones of V2

| # | Milestone | File and rule | V | The doc says | Merged behavior |
|---|---|---|---|---|---|
| 24 | notification | `notification/README.md` BR1, Outcome, events table, Non-goals; `notification/ui.md` text table | wrong | 13 events, and no other pair exists | 16 types. Add reminder, drop, and close without a response |
| 25 | notification | `notification/README.md` BR22, event 8 | stale | S10 will add the drop case | It is merged |
| 26 | waiting-automation | `automation/README.md` BR22 | wrong | The test clock moves every time that is written | `created_at` defaults, `updated_at`, `deleted_at`, and the bell times keep the real clock |
| 27 | waiting-automation | `automation/README.md` BR21, AC28; `automation/ui.md` toast | stale | The count starts at the exact release moment | It starts at the first job run, up to 5 minutes later |
| 28 | holiday-category | `holiday/README.md` BR10 and scope lines; `holiday/ui.md` help text | stale | The list affects the target proposal only | It also affects the close wait, the target shift, and the priority drop |
| 29 | it-calendar | `it-calendar/README.md` AC18; `it-calendar/ui.md` matrix | stale | Exactly five fields; IT Staff rule open | Also `assignee.id`, `department.slug`, `can_open`. IT Staff opens assigned tickets |
| 30 | dashboard-cards | `dashboard/README.md`, `dashboard/ui.md` | stale | The page is incomplete until S7 merges | S7 is merged. Four S7 cards stand above the three S12 cards |

### PRD

| # | File | V | The doc says | Now |
|---|---|---|---|---|
| 31 | `docs/prd/README.md` slices S2, S3, S5, S6; D8, D10 | stale | Open: list mode, storage, work hours, Saturday, grace period | Decided 2026-12-16 in the module READMEs. The bucket itself is an ops task |
| 32 | `docs/prd/README.md` row `target-default` | stale | `idea`, Next `SA` | Built in S5 |
| 33 | `docs/prd/README.md` release text | conflict | V1 releases first, then V2 | V2 is built on top of V1 and releases as one system (user, 2026-12-17) |

The audit missed one decided rule: the title notice of the create form (S11 BR19, AC39). T1 adds it as S2 BR34 and AC66.
Rows of `SOP decisions` in #11, #13, and #17 stay for `ARC`.

## Assumptions (applied, the user can still change them)

- A1: the home page per role wins over the greeting page (#22, #23).
- A2: a person without a role sees Akses Ditolak, not the Dashboard (#22).
- A3: the display name limit is 200, from the locked S1 contract (`e68cf73`). No user decision names a limit (#20).
- A4: V1 and V2 are one system (#33; user, 2026-12-17).
- A5: the help text of Hari Libur changes with holiday BR10. The user did not see the new text yet (#28).

## For other positions (no edit here)

- `ARC`: the same Delta rows for `api.md`, `data.md`, `flow.md`, `product-context.md`, and `navigation.md`.
- `ARC`: the milestone descriptions still say "Blocked by" for D10, D8, issue 3, issue 4, and issue 9.
- `ARC`: `docs/prd/frm-it-03-rev01.md` §1 has no row for the release split (FRM §XXV, `K`), the resolution time formula (DB-02), and the `is_system` role.
- `ARC`: the PRD row of the default target hours now has the module `ticket` and the status of S5. Please confirm it (#32).
- `ARC`: no decision says if the sidebar entry "Dashboard" stays after the home pages per role, or what a person with only an Integrasi or Log Aktivitas key sees.
- Company: rbac BR7 leaves "the IT team does not create tickets" (FRM §IV, `K`) to the ERP presets only. This needs a company answer before the rbac build.
- Company: department BR7 relies on the last login date in the staff picker. No `ui.md` row shows it.

## Tasks

| # | Track | Owner | Layer | Files | REQUIRED SKILL | Verification | Depends |
|---|---|---|---|---|---|---|---|
| T1 | docs | SA | module docs | `README.md` and `ui.md` of `auth`, `department`, `ticket`, `ticket/reply`, `ticket/assignment`, `ticket/work`, `ticket/summary` (#1 to #23) | `module-documentation` | Each changed row re-read against its decision; links resolve; `bun run check:workflow` exit 0 | – |
| T2 | docs | SA | module docs | `README.md` and `ui.md` of `notification`, `ticket/automation`, `holiday`, `it-calendar`, `ticket/dashboard` (#24 to #30) | `module-documentation` | As T1 | T1 |
| T3 | docs | SA | PRD | `docs/prd/README.md` (#31 to #33) | `module-documentation` | `bun run check:workflow` exit 0; `bun run check:positions -- --base <merge-base> --head HEAD` 0 errors | T2 |

## Execution Context

- Plan approved: user, 2026-12-17 (in the session, English: no wait for the frontend, "these docs are the source to work on BE"; read as the go-ahead)
- Execution mode: 1 (after the Plan stop; flow §5)
- Transport: inline
- Main executor: claude:claude-opus-5-5 (SA holder Epheyy)
- Code reviewer: none (docs job outside the steering files, flow §2.0)
- Review cap: -
- Finish: push + PR (user, 2026-12-17, after a review of the diff)
- Team mode: team (`origin/main`)
- Positions: SA=Epheyy; ARC=Mikael; BE=n/a; FE=n/a; QA=n/a

## Ledger

| Stage | Task | Agent:model | Commit in → out | Command | Exit | Evidence |
|---|---|---|---|---|---|---|
| EXECUTE | T1, T2, T3 | claude:claude-opus-5-5 | `fc77771` → the docs commit | self-review SA | – | 24 files. Each edited row was re-read against its decision |
| VERIFY | all | claude:claude-opus-5-5 | same | `bun run check:positions` on a temporary commit | 0 | 0 errors |
| VERIFY | all | claude:claude-opus-5-5 | same | `bun run check:workflow` | 1 | `.claude/skills must be a symlink`: the Windows checkout of this PC. The same error shows without this change |
| VERIFY | all | claude:claude-opus-5-5 | same | script: relative links and table columns of the changed files | 1 | 2 broken links, both already on `main` (`summary/README.md`, `dashboard/README.md`). 0 new |

## Record

QA report: n/a — docs only

Lessons: none yet
