# Product PRD

The feature list of Ticketing at product level. Vocabulary and invariants:
`docs/product-context.md`. Each row links to the module docs that hold the detailed
PRD-lite, ERD, flows, API, and UI. New and changed modules write `docs/modules/<module>/`.

`feature-design` keeps this table current: a design session that covers a product area adds
or updates every row it touches, in the same commit as the module docs.

## Status values

One writer per hand-off: the session that talks to the user (the inline session, or the
orchestrator in a pipeline). In team mode, that is the session of the position that hands off,
except `BE` and `FE`: `ARC` writes their hand-offs on `<branch>`. Workers, track subagents, and
track branches never write this file; it is outside every track ownership row
(`docs/ai-development-flow.md` §6.3).

| Status | Meaning | Next | Set by |
|---|---|---|---|
| `idea` | Named, no module docs yet | `SA` | the user, or `feature-discovery` when it creates the module folder |
| `ready` | Discovery passed the Ready stop (BR and AC rows). With screens, `SA` still writes `ui.md` (`feature-design` step 6 part A). The SA hand-off note is in the module README `## Ready` | `SA` while `ui.md` is open; `ARC` after the SA hand-off | `SA`: `feature-discovery` at the Ready stop, then the SA hand-off |
| `designed` | Module docs written and committed (Full: DESIGN review closed); the plan is not ready yet | `ARC` (writes the plan); `USER` when the start bundle is asked | `ARC`: `feature-design` step 7, then `feature-plan` when it asks the start bundle |
| `planned` | Design and plan approved in the start bundle (`docs/plans/`), committed before any contract task | `ARC` with contract tasks; otherwise the track positions | `ARC`, `feature-plan` (start bundle approval commit), with the plan link |
| `contract-locked` | The hand-off SHA exists: the contract commit, or the approved plan commit without contract tasks | `BE`, `FE` (the tracks of the plan) | `ARC`, in the commit of the hand-off SHA (`feature-execute`, `orchestrator` O4) |
| `in progress` | Solo mode only: track tasks running | The track positions | `feature-execute` preflight step 0 (solo). In team mode the track branches never edit this file |
| `built` | Every track PR is merged into `<branch>`; the records step waits | `ARC` | `ARC` on `<branch>`, in the commit that records the last track hand-off |
| `qa` | Records done: module docs status, PRD row, Postman | `QA` | `ARC`, the records task |
| `qa-passed` | QA report with a final `Result: PASS` and a named, dated QA sign-off; the merge waits | `USER` | Nobody writes it. `team:queue` derives it from a `qa` row and its plan's QA report. A PRD edit after the CODE approval would break `POLICY.md` → Manual merge rule, item 3 |
| `implemented` | Released: the production commit on `main` names a dev commit that holds it | `-` | Derived by `team:queue` when the QA report in the released dev commit (the newest `Source: dev@<sha>` line on `origin/main`) has the final PASS and the sign-off. The next branch that touches the row may also write it. Solo mode: `branch-finish` step 3 |

`Next` names who acts on the row now: a position code, `USER` for an approval or a merge, or
`-` when nothing waits. Two positions are written `BE, FE`. `bun run team:queue` reads this
column (`docs/team.md` → Work queue). In solo mode the one developer holds every position, and
`branch-finish` step 3 sets `implemented` before the merge, as before.

One writer per row at a time. In team mode the track branches (`<branch>-be`, `<branch>-fe`)
never edit this file. From `contract-locked` to `qa`, only `ARC` edits the row, on `<branch>`.

A `qa` row is released when its QA report in the released dev commit has the final PASS and the sign-off. `team:queue` shows it as
`implemented` with no next position, so a merged module never waits in a queue.

## Features

Ticketing starts from a copy of the DRP foundation (2026-12-16). The foundation modules keep
their behavior, but they are not verified in Ticketing yet: their rows wait for `QA`. The
product rows come from FRM-IT-03 (`docs/product-context.md` → Source Documents). Their module
names are provisional until `feature-design` creates the module folder.

`docs/prd/frm-it-03-rev01.md` records the FRM-IT-03 rules that changed in the build and holds the QA case map.

| Area | Feature | Module | Status | Next | Plan |
|---|---|---|---|---|---|
| Platform | SSO session with ERP-FLAMBOYAN: login, callback, refresh, logout, back-channel logout, session cleanup, session identity (`GET /api/app/me`), profile | `auth` | implemented | `-` | DRP foundation copy ([`docs/modules/auth/`](../modules/auth/README.md)); QA: [`ticket-fe-takeover`](../qa/2026-12-17-ticket-fe-takeover.md) |
| Platform | RBAC per-action and data-scope keys: replace the three role keys, ERP Jabatan presets equal FRM-IT-03 §IV (Rev.01 §2 row 6, gap C6) | `rbac` | implemented | `-` | [`2026-12-17-rbac-per-action-keys`](../plans/2026-12-17-rbac-per-action-keys.md); QA: [`rbac-per-action-keys`](../qa/2026-12-17-rbac-per-action-keys.md), [`ticket-fe-takeover`](../qa/2026-12-17-ticket-fe-takeover.md) |
| Platform | Activity log: list, filter, clean | `activity-log` | implemented | `-` | DRP foundation copy (no module docs). QA report: [`foundation-modules`](../qa/2026-12-18-foundation-modules.md) (PASS, signed 2026-12-18) |
| Platform | Replace the greeting with a single Dasbor IT entry and choose the home page by permission | `dashboard` | qa | `QA` | [Home requirements](../modules/dashboard/README.md) and [UI](../modules/dashboard/ui.md). Plan: [`single-it-dashboard`](../plans/2026-12-21-single-it-dashboard.md) (no contract task; the approval commit is the hand-off SHA). Replaces the greeting row of the DRP foundation (QA [`foundation-modules`](../qa/2026-12-18-foundation-modules.md), [`dashboard-entry-d4`](../qa/2026-12-18-dashboard-entry-d4.md)) |
| Service desk | V1 (S2). Tickets of the Requester: create with type and category, list, detail with history, edit while `new`, cancel; idempotent create | `ticket` | implemented | `-` | S2 `ticket-request` ([`docs/plans/2026-12-16-ticket-request.md`](../plans/2026-12-16-ticket-request.md)) |
| Service desk | V1 (S3). Replies of the Requester with attachments; attachments on create; delete of own replies and attachments; private S3 storage | `ticket` | implemented | `-` | S3 `ticket-reply-attachment` ([`docs/plans/2026-12-16-ticket-reply-attachment.md`](../plans/2026-12-16-ticket-reply-attachment.md)) |
| Service desk | V1 (S6). IT Staff queue; IT replies; start, request info, Requester answer with target shift, resolve, reopen ("Masih bermasalah"), close after 5 working days; overdue mark; first response | `ticket` | implemented | `-` | S6 `ticket-work-close` ([`docs/plans/2026-12-16-ticket-work-close.md`](../plans/2026-12-16-ticket-work-close.md)) |
| Service desk | V1 (S5). Assignment by the IT Admin: IT Staff, priority, and target time in one dialog; reassign; reject; change type and category; default target hours setting | `ticket` | implemented | `-` | S5 `ticket-assignment` ([`docs/plans/2026-12-16-ticket-assignment.md`](../plans/2026-12-16-ticket-assignment.md)) |
| Service desk | Planned start and finish for ticket assignment, detail and the IT work calendar | `ticket/assignment` | qa | `QA` | [Assignment requirements](../modules/ticket/assignment/README.md#planned-start-and-finish), plan [`2026-12-18-ticket-target-start`](../plans/2026-12-18-ticket-target-start.md) |
| Service desk | Multiple IT staff per ticket: one PIC plus helpers in assignment, Antrean Saya, detail, calendar, and workload | `ticket/assignment` | qa | `QA` | [Assignment requirements](../modules/ticket/assignment/README.md#multiple-it-staff-per-ticket), plan [`2026-12-18-ticket-multi-assignee`](../plans/2026-12-18-ticket-multi-assignee.md) |
| Service desk | Fiori benchmark of Penugasan Tiket: table fits from `lg`, filter `Sheet` below `lg`, 44px targets, visible filter labels, right-aligned dates | `ticket/assignment` | qa | `QA` | plan [`2026-12-24-fiori-ticket-assignment`](../plans/2026-12-24-fiori-ticket-assignment.md) |
| Service desk | Fiori benchmark of the shared DataTable: 12px table text, right-aligned dates through `meta.date`, pin `Tooltip`, pop-in on Kategori, Log Aktivitas, Tiket Saya, and Antrean Saya; no sideways scroll at 768–1440px | `ticket` | qa | `QA` | plan [`2026-12-24-fiori-data-table`](../plans/2026-12-24-fiori-data-table.md) |
| Service desk | Ticket board: optional kanban per ticket for the IT side (free columns, one done column, cards with target date and card assignee, progress, open-card warning at resolve); no new key | `ticket/board` | contract-locked | `BE, FE` | [Board requirements](../modules/ticket/board/README.md); plan [`2026-12-25-ticket-kanban`](../plans/2026-12-25-ticket-kanban.md) |
| Settings | V1. Roles (Requester, IT Staff, IT Admin) from ERP keys; local person directory from login; departments, one per ERP division slug, display name set by IT Admin | `department` | implemented | `-` | [`2026-12-16-ticket-roles-department`](../plans/2026-12-16-ticket-roles-department.md) ([`docs/modules/department/`](../modules/department/README.md)) |
| Service desk | V1 (S7). Menu counters on Tiket Saya, Antrean Saya, and Penugasan Tiket; Dasbor IT counts per status, priority, and category, and the average resolution time | `ticket` | implemented | `-` | S7 `ticket-dashboard` ([`docs/plans/2026-12-16-ticket-dashboard.md`](../plans/2026-12-16-ticket-dashboard.md), [`docs/modules/ticket/summary/`](../modules/ticket/summary/README.md)) |
| Service desk | Software request types and categories: five types with labels for software work, the new type "Pengadaan", and the starting categories ERP, POS, HRIS, DRP, Lainnya | `ticket` | qa | `QA` | [Ticket requirements](../modules/ticket/README.md#software-request-types-and-categories), plan [`2026-12-18-ticket-software-types`](../plans/2026-12-18-ticket-software-types.md) |
| Settings | V1 (S5). Default target hours per priority, one screen for the IT Admin | `ticket` | implemented | `-` | S5 `ticket-assignment` ([`docs/modules/ticket/assignment/`](../modules/ticket/assignment/README.md)) |
| Settings | V1 list for the form (S1, S2); V2 (S8) settings: add, rename, order, deactivate, reactivate. Categories | `category` | implemented | `-` | S8 `ticket-holiday-category` ([`docs/plans/2026-12-16-ticket-holiday-category.md`](../plans/2026-12-16-ticket-holiday-category.md)) ([`docs/modules/category/`](../modules/category/README.md)) |
| Service desk | V2 (S10). Priority drop after 5 working days without an answer, reminder one working day before, close without answer; test clock of the test server | `ticket` | implemented | `-` | S10 `ticket-waiting-automation` ([`docs/plans/2026-12-16-ticket-waiting-automation.md`](../plans/2026-12-16-ticket-waiting-automation.md), [`docs/modules/ticket/automation/`](../modules/ticket/automation/README.md)) |
| Settings | V2 (S8). Holidays: list by year, add a range, rename, delete; the target proposal skips holidays | `holiday` | implemented | `-` | S8 `ticket-holiday-category` ([`docs/plans/2026-12-16-ticket-holiday-category.md`](../plans/2026-12-16-ticket-holiday-category.md)) ([`docs/modules/holiday/`](../modules/holiday/README.md)) |
| Platform | V2 (S9). Bell notifications for the events of FRM-IT-03 §IX (adapted), the target-missed job, 90-day retention | `notification` | implemented | `-` | S9 `ticket-notification` ([`docs/plans/2026-12-16-ticket-notification.md`](../plans/2026-12-16-ticket-notification.md), [`docs/modules/notification/`](../modules/notification/README.md)) |
| Service desk | V2 (S11). IT work calendar for every user: read only, fields filtered by viewer, holidays shaded | `it-calendar` | implemented | `-` | S11 `it-calendar` ([`docs/plans/2026-12-16-it-calendar.md`](../plans/2026-12-16-it-calendar.md)) |
| Service desk | V2 (S12). Dasbor IT for the IT Admin: cards Lewat Target, Beban Kerja Staf, Rata-rata Respons Pertama | `ticket` | qa | `QA` | S12 `ticket-dashboard-cards` ([`docs/plans/2026-12-16-ticket-dashboard-cards.md`](../plans/2026-12-16-ticket-dashboard-cards.md), [`docs/modules/ticket/dashboard/`](../modules/ticket/dashboard/README.md)). Layout and charts (BR16 to BR19): plan [`it-dashboard-layout`](../plans/2026-12-22-it-dashboard-layout.md) |

Records of 2026-12-18 (T5): every `implemented` row has its BE and FE track merged on `main`
(S1 to S12 except the removed S4; FE in PR #162, merge `52b6c74`). The QA report
[`ticket-fe-takeover`](../qa/2026-12-17-ticket-fe-takeover.md) has `Result: PASS` and the
sign-off of Mikael Aditya N, 2026-12-18. Its head commit `8ed3be3` is an ancestor of `main`.
It covers the modules `ticket` (all sub-features), `category`, `department`, `holiday`,
`it-calendar`, `notification`, `rbac`, and `auth`. Rows `activity-log`
and `dashboard` stay `qa` until the QA sign-off of
[`foundation-modules`](../qa/2026-12-18-foundation-modules.md).

Add a row before the design session starts. Rename nothing after a module folder exists: the
module name is the key.

## Delivery slices

The service desk rows above are built in 12 slices (SA slicing, 2026-12-16). Each slice is one
`feature/` branch and one Full plan with a `be` and an `fe` track, closed by its own QA report.
The plan topic equals the GitHub milestone title, so `github-tracking` reuses the milestone.
V1 and V2 are one system: V2 is a new version on top of V1 (user, 2026-12-17). V1 names the scope of
S1 to S7, and V2 names the scope of S8 to S12 (FRM-IT-03 §XXV). The V1 + V2 regression covers both.
The version names do not set the build order: D11 and "Build order" below.

| Slice | Plan topic (milestone) | Scope (FRM-IT-03 features) | Transitions | Depends | Open decisions |
|---|---|---|---|---|---|
| S1 | `ticket-roles-department` ([#1](https://github.com/mandalikaitdeveloper/ticketing/milestone/1)) | Requester, IT Staff, and IT Admin keys and the manifest; user directory; departments from `erp_division`, display name by IT Admin (F-01, F-27 without head and backup); initial categories | – | – | – (D1, D2, D10 decided: `docs/modules/department/README.md` → Clarifications) |
| S2 | `ticket-request` ([#2](https://github.com/mandalikaitdeveloper/ticketing/milestone/2)) | Create, list, detail with history, and cancel for tickets of all four request types; status validator; optimistic version (F-02, F-03 without attachments, F-04, F-05, F-07) | T1 (all types → `new`), T4 | S1 | – (D10 decided: `docs/modules/ticket/README.md` → Clarifications Q3) |
| S3 | `ticket-reply-attachment` ([#3](https://github.com/mandalikaitdeveloper/ticketing/milestone/3)) | Replies with sender identity; attachments on create and reply (F-06, NF-04) | – | S2 | – (D8 decided: `docs/modules/ticket/reply/README.md` → Clarifications Q1, ADR 0014) |
| S4 | `ticket-approval` ([#4](https://github.com/mandalikaitdeveloper/ticketing/milestone/4), closed) | Removed 2026-12-16: no approval step (user decision, `docs/modules/department/README.md` → Clarifications Q11). Access and Project tickets go straight to `new` | – | – | – |
| S5 | `ticket-assignment` ([#5](https://github.com/mandalikaitdeveloper/ticketing/milestone/5)) | IT Admin queue; assign with staff, priority, and target; reassign; reject; change type, category, priority, target; default targets (F-10 to F-14, F-28) | T5, T6, T8 | S2 | – (issues 4 and 9 decided: `docs/modules/ticket/assignment/README.md` → Clarifications Q2, Q3) |
| S6 | `ticket-work-close` ([#6](https://github.com/mandalikaitdeveloper/ticketing/milestone/6)) | IT Staff queue; start, ask info, requester reply, resolve, still broken, close; overdue and on-time flags; first response (F-15 to F-19) | T7, T9, T10, T12, T13, T14 | S3, S5 | – (issue 3 decided: `docs/modules/ticket/work/README.md` → Clarifications Q1) |
| S7 | `ticket-dashboard` ([#7](https://github.com/mandalikaitdeveloper/ticketing/milestone/7)) | Follow-up counters in the menu; IT Admin dashboard numbers (F-22, F-25) | – | S6 | – |
| S8 | `ticket-holiday-category` ([#8](https://github.com/mandalikaitdeveloper/ticketing/milestone/8)) | Holidays and the working-day calculator with holidays; category settings (F-29, F-30) | – | S5 | – |
| S9 | `ticket-notification` ([#9](https://github.com/mandalikaitdeveloper/ticketing/milestone/9)) | Bell notifications (F-23) | – | S2, S3, S5, S6 | – |
| S10 | `ticket-waiting-automation` ([#10](https://github.com/mandalikaitdeveloper/ticketing/milestone/10)) | Priority drop every 5 working days, reminder, close without response (F-20, F-21) | T11, T15 | S8, S9 | – |
| S11 | `it-calendar` ([#11](https://github.com/mandalikaitdeveloper/ticketing/milestone/11)) | IT work calendar (F-24) | – | S6, S8; lock after S6 and S8 (S11 Q1) | – |
| S12 | `ticket-dashboard-cards` ([#12](https://github.com/mandalikaitdeveloper/ticketing/milestone/12)) | Dashboard cards: overdue, staff workload (F-26), first response average (FRM-IT-03 §XVII, user Q1 of S12); S12 creates the page Dasbor IT and S7 adds its cards to it (S12 Q2) | – | S6; contract lock after the S6 lock (S12 BR9) | – |

Transitions T1 to T16 are those of FRM-IT-03 §VII. Feature IDs F-01 to F-30 and the issue
numbers come from the SA draft for FRM-IT-03 (draft 2, outside the repo). The discovery of each slice copies its rules into the
module README as BR and AC rows. Decisions (decided and open):

- D1 (decided 2026-12-16, user): Ticketing keeps a local person table that each login updates.
  It holds name, email, ERP division, Jabatan, and permission keys. A person shows in the IT
  Staff list and the employee list only after the first login. No ERP change.
- D2 (decided 2026-12-16, user): one department per ERP division slug, created at the first login; IT Admin sets the display name.
- D8 (decided 2026-12-16, user): private S3-type storage (ADR 0014). The bucket itself is an operations task.
- D10 (decided per screen, user): each `ui.md` → List loading mode holds the decision. A new list needs its own decision (`AGENTS.md` → Open decisions).
- D11 (decided 2026-12-17, user): the build order follows the code dependencies, not the
  releases. The `Depends` column lists the slices whose `be` code a slice needs. The repo has
  only `main`, so each deploy holds every merged slice. A V1 deploy after S7 therefore also
  holds each of S8, S9, S11, and S12 that merged before it. The V1 regression must cover them.

A slice cannot pass its Ready stop while one of its open decisions is open.

### Build order

The `be` tracks run in waves (D11). Each slice has its own worktree, its own development and
test databases, and its own `REDIS_DB` pair (`docs/ai-development-flow.md` §6.4). A wave starts
after the user merges every `be` PR of the previous wave into `main`, or earlier as a stacked
branch when each `be` track that it needs is settled (CODE review `APPROVED`, `backend-verify`
green). A stacked branch forks from that track branch. It rebases on `main` after the earlier PR
merges, and its PR merges after that PR (user request 2026-12-17).

| Wave | Slices | Needs the `be` code of |
|---|---|---|
| W1 | S1 | – |
| W2 | S2 | S1 |
| W3 | S3, S5 | S2 |
| W4 | S6, S8 | S6: S3, S5. S8: S5 |
| W5 | S7, S9, S11, S12 | S7, S12: S6. S9: S2, S3, S5, S6. S11: S6, S8 |
| W6 | S10 | S8, S9 |

- Slices of one wave can change the same file, for example `ticket.service.ts` and
  `ticket.utils.ts` in W3. The first PR merges. The next PR rebases on `main` before its merge.
- The waves order the `be` tracks only. An `fe` track starts when its contract and the `be`
  routes that it calls are on `main`. The slice notes still apply, for example S7 adds its
  cards to the Dasbor IT page of S12 (S12 Q2).

## Design session scope

A design session can take one of two scopes. Say which one in the `feature-design` batch.

| Scope | When | Output |
|---|---|---|
| `product` | A new product area with several modules, designed together so the contracts agree from the start | One row per module here; one `docs/modules/<module>/` folder per module; shared entities named once in `data.md` of the owning module |
| `module` | One module, for example a new report or a change to the purchase order flow | One row here; one module folder |

Both scopes produce the same module docs. The plan that follows may cover one module or the
whole area (`docs/team.md` → Rules that change from `solo`).
