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
| `implemented` | Merged to `main`: released | `-` | Derived by `team:queue` when the QA report at `origin/main` has the final PASS and the sign-off. The next branch that touches the row may also write it. Solo mode: `branch-finish` step 3 |

`Next` names who acts on the row now: a position code, `USER` for an approval or a merge, or
`-` when nothing waits. Two positions are written `BE, FE`. `bun run team:queue` reads this
column (`docs/team.md` → Work queue). In solo mode the one developer holds every position, and
`branch-finish` step 3 sets `implemented` before the merge, as before.

One writer per row at a time. In team mode the track branches (`<branch>-be`, `<branch>-fe`)
never edit this file. From `contract-locked` to `qa`, only `ARC` edits the row, on `<branch>`.

A `qa` row is released when its QA report at `origin/main` has the final PASS and the sign-off. `team:queue` shows it as
`implemented` with no next position, so a merged module never waits in a queue.

## Features

Ticketing starts from a copy of the DRP foundation (2026-12-16). The foundation modules keep
their behavior, but they are not verified in Ticketing yet: their rows wait for `QA`. The
product rows come from FRM-IT-03 (`docs/product-context.md` → Source Documents). Their module
names are provisional until `feature-design` creates the module folder.

| Area | Feature | Module | Status | Next | Plan |
|---|---|---|---|---|---|
| Platform | SSO session with ERP-FLAMBOYAN: login, callback, refresh, logout, back-channel logout, session cleanup, session identity (`GET /api/app/me`), profile | `auth` | qa | `QA` | DRP foundation copy ([`docs/modules/auth/`](../modules/auth/README.md)) |
| Platform | Activity log: list, filter, clean | `activity-log` | qa | `QA` | DRP foundation copy (no module docs) |
| Platform | Integration clients and API keys; integration API auth (no resource route) | `integration-client` | qa | `QA` | DRP foundation copy (no module docs) |
| Platform | Dashboard: greeting screen (V1 keeps the existing dashboard; V2 adds the Lewat target and Beban kerja staf cards) | `dashboard` | qa | `QA` | DRP foundation copy (no module docs) |
| Service desk | V1. Tickets: create with type, category, and attachments; list and detail with history; replies with attachments; cancel; start, request info, resolve, reopen ("Masih bermasalah"), close; overdue mark | `ticket` | idea | `SA` | - |
| Service desk | V1. Approval of access and project requests by the department head or the backup approver; IT Admin picks another approver | `approval` | idea | `SA` | - |
| Service desk | V1. Assignment by the IT Admin: IT Staff, priority, and target time in one dialog; reassign; reject; change type and category | `ticket` | idea | `SA` | - |
| Settings | V1. Departments: map the ERP division, set the head and the backup approver | `department` | idea | `SA` | - |
| Settings | V1. Default target hours per priority | `target-default` | idea | `SA` | - |
| Settings | V1 list for the form; V2 add and deactivate. Categories | `category` | idea | `SA` | - |
| Service desk | V2. Priority drop after 5 working days without an answer, reminder one working day before, close without answer | `ticket` | idea | `SA` | - |
| Settings | V2. Holidays for the working-day count | `holiday` | idea | `SA` | - |
| Platform | V2. Bell notifications for every event of FRM-IT-03 §IX | `notification` | idea | `SA` | - |
| Service desk | V2. IT work calendar for every user | `it-calendar` | idea | `SA` | - |

Add a row before the design session starts. Rename nothing after a module folder exists: the
module name is the key.

## Design session scope

A design session can take one of two scopes. Say which one in the `feature-design` batch.

| Scope | When | Output |
|---|---|---|
| `product` | A new product area with several modules, designed together so the contracts agree from the start | One row per module here; one `docs/modules/<module>/` folder per module; shared entities named once in `data.md` of the owning module |
| `module` | One module, for example a new report or a change to the purchase order flow | One row here; one module folder |

Both scopes produce the same module docs. The plan that follows may cover one module or the
whole area (`docs/team.md` → Rules that change from `solo`).
