# 0018 Ticket notification write

Status: Proposed (2026-12-16, design of slice S9 `ticket-notification`). Accepted at the start bundle of `docs/plans/2026-12-16-ticket-notification.md`.

## Context

FRM-IT-03 §IX lists the events of a ticket and who gets a bell notification for each. §XV says that each action changes the ticket, writes the history, and creates the notifications in one transaction. It also names a `dedupe_key` that stops a double notification (NF-07, HK-10).

The events come from the services of four slices: S2 (create, cancel), S3 (reply), S5 (assign, reassign, reject), and S6 (work and close). S10 adds scheduled events. One target event comes from a job of S9. Each slice must call the same recipient rules, or the bell drifts from the FRM table.

Rule A02 forbids a service import across top-level features (`apps/api/src/test/arch/slices.arch.test.ts`). The services of the ticket module cannot import a service of a separate top-level `notification` feature. `src/lib/` must stay free of business rules (A08), so it cannot hold the recipient rules.

## Decision

1. **The notification feature lives inside the ticket module.** The backend folder is `apps/api/src/modules/application/ticket/notification/`. The ticket services import its writer from their own top-level feature, so A02 holds. The web folder is `apps/web/src/features/ticket/notification/` (module parity). The contract is `packages/shared/src/ticket/notification/`. The docs folder is `docs/modules/notification/`, the module name of the PRD row.
2. **One writer, called in the transaction of the event.** `notifyTicketEvent(tx, event)` takes the transaction client of the caller (A05). Each ticket action calls it after its history row and before the commit (0013 decision 2). A failure rolls the action back. No queue sits between the action and the notification. The row in `notifications` is the final record that the bell reads. So the outbox problem of a second system does not exist.
3. **One pure recipient resolver.** A pure function maps the event and the set of IT Admins to a list of `(recipient, audience)`. The event holds the type, the actor, the actor role, the requester, the assignee, and the previous assignee. It removes the actor and keeps one row for each person, with a fixed audience order. The FRM white-box case WB-12 tests this function as a table. The IT Admin set is the `persons` rows with the IT Admin key flag of the last login.
4. **One unique key for every source.** `notifications` has a unique `(recipient_id, dedupe_key)`. An action event uses `<type>:<number>:v<version>`, because each ticket change has a new version (0013). A scheduled event uses the schedule value, for example the target time. Every writer inserts with `ON CONFLICT DO NOTHING`. A replay, a retry, and a parallel job run write nothing new.
5. **No stored text.** A row stores the type, the audience, the ticket number, and the staff named by the event. The web renders the Indonesian text and reads the current title and the current name. A rename or a title edit never leaves an old text, and the table holds no copy of user text.
6. **Scheduled events run as BullMQ Job Schedulers in the worker.** Each job has a fixed scheduler id and an explicit `tz` (J09). It takes a Redis `SET NX` lock and runs one set-based SQL statement. The unique key of decision 4 makes the job idempotent (J03). A retention job deletes rows older than 90 days.
7. **New events extend the same parts.** A later slice adds a value to `NotificationType` and a row to the resolver table. It adds a call or a job. It does not add a second writer or a second table. S10 adds the reminder, the priority drop, and the branch "prioritas pernah turun".

## Consequences

- Every ticket action gains one or two queries in its transaction (the IT Admin set and one insert). The row lock of the ticket is held a little longer.
- The notification code imports nothing from the person or ticket services. It reads `persons` and `tickets` with table queries.
- A ticket service that forgets the call drops the event silently. Each call site needs a route-level test that asserts the recipients (README → AC1 to AC14).
- The bell shows a title to a recipient who may no longer open the ticket. FRM-IT-03 §X already shows every title to every employee in the calendar, so this adds no exposure.
- An IT Admin who loses the key gets notifications until the next login. The flags are those of the last login (S1 BR4).

## Alternatives

| Option | Why not |
|---|---|
| A top-level `notification` feature, with an event bus or a hook registry that the ticket services call | Adds an abstraction with one implementation (A07) and an indirect call that the tests must trace. The A02 rule is met by the folder place instead |
| A BullMQ job per event that writes the notifications after the commit | A crash between the commit and the enqueue loses the notification (J02). FRM-IT-03 §XV asks for one transaction |
| A stored `message` text (FRM-IT-03 §XIII) | Goes stale after a rename or a title edit, copies user text, and needs its own retention (user Q9) |
| The recipient set computed at read time | The set would change when a key or the assignee changes. The FRM tests a fixed set per event (NT-01) |

## Revisit when

- A second module (not the ticket) needs notifications. Then the writer moves to a shared place, and A02 needs an explicit exception or a lib contract.
- A second channel (email, WhatsApp) is approved. FRM-IT-03 §XXVI no. 4 rules it out today.
- The IT Admin set grows past a few hundred persons. Then one event writes many rows inside the ticket lock.
