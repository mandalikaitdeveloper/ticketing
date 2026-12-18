# 0024 Planned start of a ticket assignment

Status: Accepted (2026-12-18, start bundle of `docs/plans/2026-12-18-ticket-target-start.md`; issue #183). Amends 0015 (validator rows and proposal anchor) and 0019 (scheduled bar start). Module docs: `docs/modules/ticket/assignment/` → Planned start and finish, `docs/modules/it-calendar/`.

## Context

S5 stores one target per assignment: `tickets.target_at`, the finish. The IT work calendar starts a scheduled bar on the day of the latest assignment history row (ADR 0019).
An IT Admin who assigns a ticket today for work next week cannot record the intended start. SA approved BR25–BR35 and AC77–AC92 on 2026-12-18 (assignment README → Planned start and finish).

The facts that constrain the design:

- `target_at` has four writers: assign, reassign, change priority, and the Requester answer that shifts it after a wait (`reply.service.ts`). The shift only moves it later.
- An assigned ticket leaves `new` through the start of work (T7) or a reject (T5). No transition returns a ticket to `new`. So "status `new` with an assignee" is the only state in which work has not begun and the ticket is still live (`ticket.utils.ts` → `TRANSITIONS`).
- The S5 proposal reads holidays from today for 400 days (ADR 0017 decision 4). A future start needs the window from the start day.
- Assignments created before this change have no planned start. BR34 forbids an invented value.

## Decision

1. **One nullable column `tickets.planned_start_at`.** It is the business input of the IT Admin, as `target_at` is (BR8). Two CHECKs guard it. `tickets_planned_start_assigned`: it is null, or the ticket has an assignee. `tickets_planned_start_order`: while the status is `new`, a set start is earlier than `target_at`. The order CHECK ends when the status leaves `new`, as decision 4 does. No backfill: older rows keep null (BR34).
2. **The start mode is a boundary choice, not stored.** A request that sets a start carries `start_mode` (`now` or `scheduled`). `now` makes the server store its own `now` of the request, and `planned_start_at` must be absent. `scheduled` requires `planned_start_at`, later than `now`. On assign, `start_mode` is required. On reassign and change priority, an absent `start_mode` keeps the stored start. No request accepts an explicit null start. The stored value does not record the mode.
3. **A new validator action `change_start`.** It starts from `new` with an assignee only, so a reject also locks the start. A request that changes the start is checked as `change_start` too, as ADR 0015 decision 8 does for `change_target`. So a start change after work begins gives 409 `INVALID_STATUS_TRANSITION`, and a reopen never unlocks it (BR30).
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
| An order CHECK without the status condition | Q10 allows a finish before the planned start after work begins |
| Accept `planned_start_at: null` to mean "now" | Null would have two readings. On the edit routes, an absent start keeps the stored value, and `planned_start_at: null` is always refused. One explicit mode removes the ambiguity |

## Consequences

- `RequestTicketAssignSchema` requires `start_mode`, and `planned_start_at` with `scheduled`. A client that sends the old body gets 422. The web change ships in the same branch (L034). An open tab with the old bundle must reload before the next assignment.
- `ResponseTicketSchema` and the queue item gain `planned_start_at` (nullable). `TICKET_ACTIONS` gains `change_start`.
- The history rows `assigned`, `reassigned`, and `reprioritized` may hold `planned_start_at`. The actual start stays the `started` row (BR27).
- One migration: one column and two CHECKs. Existing rows pass both because the column is null.
- After an early start, detail can show a finish before the planned start. This is the accepted cost of Q10.

## Revisit when

- A rule needs the start mode after the save, or a deadline for the start.
- A transition returns a started ticket to `new`. Then `change_start` needs a "started" fact instead of the status.
