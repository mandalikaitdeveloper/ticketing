# 0025 Helpers of a ticket assignment

Status: Accepted (2026-12-18, start bundle of `docs/plans/2026-12-18-ticket-multi-assignee.md`). Amends 0015 (validator relations), 0019 (calendar staff filter), 0020 (workload count), and 0023 (the "assigned" relation of the key families). Module docs: `docs/modules/ticket/assignment/` → Multiple IT staff per ticket.

## Context

A ticket has one IT Staff member, `tickets.assignee_id`. The user decided (2026-12-18, Q11–Q21) that a ticket has one PIC plus helpers. Only the PIC runs work actions. Helpers read, reply, and count in Antrean Saya, the calendar, the workload card, and the staff picker.

The relation "assigned" (`assignee_id = person`) serves four purposes today: the read scope, the reply scope, the close scope, and the grants of the work actions (`packages/shared/src/rbac/scope.ts:36–44`, `ticket.utils.ts:95–110`). Helpers need the first two and not the last two.

## Decision

1. **The PIC stays `tickets.assignee_id`.** Every PIC rule (validator key `(status, assigned)`, CHECK `tickets_assignment_complete`, lateness, work actions, close scope) keeps its meaning and code. No rename.
2. **Helpers are rows of a new table `ticket_helpers`** (`ticket_number`, `person_id`, `created_at`; primary key on the pair; FKs `Restrict`). A removed helper is a hard delete: the history row keeps the record (S17). The service writes the rows inside the locked ticket transaction (D14) and checks "helper ≠ PIC" and "helpers need a PIC" first. Two deferred constraint triggers back both rules in the database (D13).
3. **Two relations instead of one.** `assigned` keeps "the person is the PIC". A new relation `team` means "the person is the PIC or a helper". `TicketRowScope` splits: the read and reply families use `team` for their `-assigned` keys; the close family and the work action grants keep `assigned`. The scope helpers and `canOpenTicketDetail` take the helper ids. A scope check locks the ticket first and then reads `ticket_helpers` in a separate query, so a helper removed while waiting is refused.
4. **Contract.** Requests gain `helper_ids` (array of person ids, unique, at most 100 = the staff picker page). Assign: optional, default empty. Reassign and change priority: optional; absent keeps the helpers (reassign also drops the new PIC from them). Answers gain `helpers` (`id`, `name`) on the detail, the queue item, and the calendar entry, `viewer_relation` on the detail (the web picks the IT view from it), and `role` (`pic` or `helper`) on the worklist item.
5. **A new validator action `change_helpers`** from `new`, `in_progress`, `waiting_requester` with a PIC, granted by `ticket:assign`. A request that carries `helper_ids` is checked as it, as ADR 0015 decision 8 does for `change_target`.
6. **History** keeps the five S5 types. The `assigned`, `reassigned`, and `reprioritized` rows add `helpers` (old and new lists of `{ id, name }`) when they change.
7. **Notifications** add the types `ticket_helper_added` and `ticket_helper_removed` and the audience `helper`, one row per added or removed helper, except the actor and except a helper who becomes the PIC in the same save, with `staff_id` null. The CHECK `notifications_staff_by_type` holds unchanged. Lateness and the other events keep their recipients.
8. **Counts.** The worklist active tabs and history, the menu counter, `open_tickets`, the workload open count, and the calendar staff filter match the PIC or a helper, counted as distinct (ticket, person) pairs. "Perlu Ditutup", the workload late count, the late list, and the calendar bar owner stay the PIC.

## Alternatives

| Option | Why not |
|---|---|
| A many-to-many `ticket_assignees` table with a `is_pic` flag, drop `assignee_id` | Rewrites every PIC rule, the CHECK, the validator key, lateness, and 84 references for no new rule |
| A `helper_ids uuid[]` column on `tickets` | No FK to `persons`, no index for "my tickets as helper", and the delete rule of a person cannot hold |
| Reuse the relation `assigned` for helpers | Gives helpers the work and close actions (BR37) |

## Consequences

- Two migrations. `20261218150844_ticket_helpers`: the table, its FKs, the index on `person_id` (worklist and counts), two deferred constraint triggers, two values of `NotificationType`, and one value of `NotificationAudience`. `20261218160000_ticket_helpers_live_row`: `ticket_helpers_need_pic` skips a row deleted later in the same transaction. No CHECK changes.
- Reads that filter "my tickets" add an `EXISTS` on `ticket_helpers`. The queue and the calendar read the helpers of a page in one batched query (D09).
- Existing tickets have no helper rows (A17).

## Revisit when

- Helpers get work actions, or a ticket needs two PICs.
