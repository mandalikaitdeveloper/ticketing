# 0024 Planned start of a ticket assignment

Status: Proposed (2026-12-18, ARC design of issue #183; branch `feature/ticket-target-start`). Amends 0015 (validator rows and proposal anchor) and 0019 (scheduled bar start). Module docs: `docs/modules/ticket/assignment/` → Planned start and finish, `docs/modules/it-calendar/`.

## Context

S5 stores one target per assignment: `tickets.target_at`, the finish. The IT work calendar starts a scheduled bar on the day of the latest assignment history row (ADR 0019).
An IT Admin who assigns a ticket today for work next week cannot record the intended start. SA approved BR25–BR35 and AC77–AC92 on 2026-12-18 (assignment README → Planned start and finish).

The facts that constrain the design:

- `target_at` has four writers: assign, reassign, change priority, and the Requester answer that shifts it after a wait (`reply.service.ts`). The shift only moves it later.
- A ticket leaves `new` only through the start of work (T7). No transition returns a ticket to `new`. So "status `new` with an assignee" means "work has not begun" (S6 flow.md).
- The S5 proposal reads holidays from today for 400 days (ADR 0017 decision 4). A future start needs the window from the start day.
- Assignments created before this change have no planned start. BR34 forbids an invented value.

## Decision

1. **One nullable column `tickets.planned_start_at`.** It is the business input of the IT Admin, as `target_at` is (BR8). A CHECK keeps it inside the assignment: it is null, or the ticket has an assignee. The CHECK does not order the two targets, because the order rule ends when work begins (decision 4). No backfill: older rows keep null (BR34).
2. **The start mode is a boundary choice, not stored.** Requests carry `start_mode` (`now` or `scheduled`). `now` makes the server store its own `now` of the request. `scheduled` requires `planned_start_at`, later than `now`. The stored value does not record the mode.
3. **A new validator action `change_start`.** It starts from `new` with an assignee only. A request that changes the start is checked as `change_start` too, as ADR 0015 decision 8 does for `change_target`. So a start change after work begins gives 409 `INVALID_STATUS_TRANSITION`, and a reopen never unlocks it (BR30).
4. **Order of the two targets is a field rule while work has not begun.** A changed start must be later than `now`. While the status is `new`, the resulting finish must be later than the resulting start. After work begins, a finish change only needs to be later than `now` (user decision Q10, 2026-12-18). An unchanged value skips its "later than now" check, as BR7 does today. Each failure is 422 on its field.
5. **The proposal anchor is the planned start.** `GET /target-suggestion` takes an optional `start_at`. Without it the anchor is `now`, as before. The holiday window starts at the Jakarta day of the anchor and covers 400 days.
6. **The scheduled bar starts on the planned start day.** The calendar uses `COALESCE(planned_start_at, latest assignment time)` for `new` with an assignee. Other labels keep their start (first `started` row). This replaces the scheduled row of ADR 0019 → Bar dates for tickets that have a start.
7. **Lateness and the wait shift read only `target_at`** (BR33). The planned start never changes status, starts no job, and sends no notification (BR27).

## Alternatives

| Option | Why not |
|---|---|
| Store the mode (`start_mode` column) | No rule reads it after the save. The history row and `planned_start_at` hold the facts |
| Backfill older rows with the assignment time | BR34 forbids an invented start. The calendar fallback gives the same bar |
| A new status `scheduled` | BR27: the planned start never changes status. It would also change every S6 transition |
| A CHECK `planned_start_at < target_at` | Q10 allows a finish before the planned start after work begins |
| Accept `planned_start_at: null` to mean "now" | Null also means "no change" on the edit routes. One explicit mode removes the ambiguity |

## Consequences

- `RequestTicketAssignSchema` gains two required inputs. A client that sends the old body gets 422. The web change ships in the same branch (L034).
- `ResponseTicketSchema` and the queue item gain `planned_start_at` (nullable). `TICKET_ACTIONS` gains `change_start`.
- The history rows `assigned`, `reassigned`, and `reprioritized` may hold `planned_start_at`. The actual start stays the `started` row (BR27).
- One migration: one column and one CHECK. Existing rows pass the CHECK because the column is null.
- After an early start, detail can show a finish before the planned start. This is the accepted cost of Q10.

## Revisit when

- A rule needs the start mode after the save, or a deadline for the start.
- A transition returns a started ticket to `new`. Then `change_start` needs a "started" fact instead of the status.
