# 0015 Working time and the assignment key of the validator

Status: Proposed (2026-12-16, design of slice S5, `docs/modules/ticket/assignment/`). It becomes Accepted at the start bundle of the S5 plan. Builds on 0013 (ticket change contract). Slices S8 and S10 reuse the working-time part.

## Context

Slice S5 proposes a target time for a ticket from the default hours of its priority. The count is in calendar hours, and a result on a weekend moves to Monday (user Q2, Q3; BR8, BR9). Slice S8 adds holidays to the same count. Slice S10 counts working days for the priority drop and the close without a response. Without one shared function, each slice would write its own weekday check, its own time zone handling, and its own holiday rule.

Slice S5 also assigns a ticket without a change of status (T6 keeps `new`). The validator of 0013 reads the pair (action, status). It cannot tell a `new` ticket with an assignee from one without. The edit and cancel rules of S2 depend on that fact (S2 Q8). 0013 names this case under "Revisit when".

## Decision

1. **One working-time module.** `apps/api/src/lib/working-time.ts` holds pure functions. It imports no Prisma and no module (A08). S5 builds one public function: `proposeTarget(from, hours, isWorkingDay?)`. S10 adds `addWorkingDays` to the same file when it has an endpoint and a test. A function without a consumer is not written.
2. **Calendar hours, then a day check.** The function adds `hours` as exact time to `from`. It reads the calendar day of the result in Asia/Jakarta. While that day is not a working day, it adds 24 hours. The time of day stays the same. It stops after 366 steps and throws, which guards against a predicate that is never true. The input is a whole number of hours from 1 to 720 (BR10).
3. **The working-day predicate is an argument.** `isWorkingDay(day)` takes a calendar day of Asia/Jakarta (year, month, day). The default is Monday to Friday. S8 passes a predicate that also refuses the dates of its holiday table. The service loads the holiday dates first, then passes a sync predicate. S5 has no holiday data and uses the default.
4. **One time zone constant.** The zone is the IANA name `Asia/Jakarta`, held in one constant of the module. The weekday comes from `Intl.DateTimeFormat` with that zone, not from a fixed offset in code. Asia/Jakarta has no daylight saving time, so adding 24 hours keeps the time of day. A change of the zone is one constant. Times are stored in UTC (S2 BR18).
5. **The server stores the value that the IT Admin sends.** The proposal is a read. The write endpoints check that the target is later than the time of the request and store it. They never recompute it, and a later change of a default or a holiday never moves a stored target (BR8, BR10; FRM-IT-03 §XI no. 16).
6. **The validator key is the pair `(status, assigned)`.** The state that `transition(action, state)` reads is `{ status, assigned }`. `assigned` is true when `assignee_id` is not null. The service reads it under the row lock of 0013 decision 2. The table stays one pure table. A row names the statuses it starts from, one of the values "no assignee", "assigned", or "any", the end status, and the actor kind. The S2 rows edit and cancel get the value "no assignee".
7. **The actor kind filters the viewer actions.** `allowedActions(state, role)` returns the actions of the table that start from `state` and belong to the role. The route guard still decides who may call an endpoint. The detail answer carries the result, so the web copies no rule.
8. **A field rule that depends on the status is a second action.** The rule "no change of target while the ticket waits for the Requester" is the row `change_target`. A request that carries `target_at` is checked as `change_target`. The rule stays in the table, not in a service branch.

Worked examples (all times Asia/Jakarta, UTC+7; the default hours are 8, 24, and 48):

| From | Priority (hours) | Raw result | Proposal |
|---|---|---|---|
| Mon 11 Jan 2027 10:00 | high (8) | Mon 11 Jan 18:00 | Mon 11 Jan 18:00 |
| Mon 11 Jan 2027 10:00 | medium (24) | Tue 12 Jan 10:00 | Tue 12 Jan 10:00 |
| Fri 15 Jan 2027 10:00 | medium (24) | Sat 16 Jan 10:00 | Mon 18 Jan 10:00 |
| Fri 15 Jan 2027 10:00 | low (48) | Sun 17 Jan 10:00 | Mon 18 Jan 10:00 |
| Fri 15 Jan 2027 20:00 | high (8) | Sat 16 Jan 04:00 | Mon 18 Jan 04:00 |
| Sat 16 Jan 2027 00:30 (15 Jan 17:30 UTC) | high (8) | Sat 16 Jan 08:30 | Mon 18 Jan 08:30 |

## Consequences

- S8 changes the predicate and its data, not the function. S10 adds one function and reuses the predicate and the zone.
- S5 does not know holidays. A proposal can fall on a holiday, and the IT Admin can change it (AC26). The stored target never moves after S8 adds the holidays.
- The night hours count. An assignment on Monday at 17:00 with priority high proposes Tuesday at 01:00. This is the rule of Q2 and the IT Admin changes the value freely.
- The validator table grows by a column. It stays under a screen of rows. Each row has an endpoint and a test, so no row waits for a later slice.
- A slice that needs another ticket fact in the key, for example "has a reply", writes a new decision record. The state stays small on purpose.
- The web needs no copy of the table or of the calendar. It reads `allowed_actions` and the proposal from the server (FA01).
- Tests pass `now` as an argument. They need no clock mock.

## Revisit when

- A later slice clears the assignee, the priority, or the target. Then it must clear all three or change the CHECK `tickets_assignment_complete`. Every S1, S2, and S5 writer of the three columns is listed in `docs/modules/ticket/assignment/data.md` → Data rules.
- The office works on a Saturday, or a company calendar replaces the Monday to Friday default. Then the default predicate changes.
- A deployment needs a zone other than Asia/Jakarta. Then the constant becomes a setting, and the product text "Asia/Jakarta" (S2 BR18) changes.
- The validator table needs data that is not on the ticket row, or passes a screen of rows. Then split it by actor kind (0013).
- S10 counts working days across a holiday range that needs a preloaded set larger than one request can load. Then the predicate takes a cache.
