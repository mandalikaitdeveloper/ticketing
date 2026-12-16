# 0019 IT work calendar: one derived read with a viewer field filter

Status: Proposed (2026-12-16, design of slice S11 `it-calendar`). Accepted at the start bundle of the S11 plan.

## Context

FRM-IT-03 §X (`K`) gives every role an IT work calendar. Its content comes from the tickets, so nobody types data twice. Another employee may see five fields of a ticket. The Requester of that ticket and the IT team may also see the priority and the "Lewat target" mark. FRM §XV adds that the calendar API sends only what the viewer may see.

Every ticket read so far is scoped: the Requester reads own tickets (S2), and the IT Admin reads all (S5). No read exists for every role. The bar dates need facts that S6 (start, resolve, overdue mark, close kind, IT Staff detail rule) and S8 (holidays) own. Both run in parallel and are not locked. The user decided that S11 locks after them and adds no column for their facts (S11 Q1).

Three questions shape more than one module: where the calendar code lives, how one answer shape serves viewers with different rights, and where the rule "may this viewer open this ticket" lives, because the ticket detail and the calendar both need it.

## Decision

1. **A top-level module that only reads.** The module is `it-calendar`: `apps/api/src/modules/application/it-calendar/`, `packages/shared/src/it-calendar/`, `apps/web/src/features/it-calendar/`, and the web route `/it-calendar`. The service reads `tickets`, `ticket_changes`, `persons`, `departments`, and the S8 holiday table through Prisma. It imports no service of another feature (A02). It owns no model and writes nothing. Every bar is derived at read time from the ticket facts and `now`. A stored calendar table would repeat the ticket facts and could disagree with them.
2. **One answer shape, filled per viewer.** An entry always has the five public fields, `can_open`, and `detail`. `detail` holds the number, the priority, and the overdue or late mark. It is null when the viewer is not the Requester of the ticket and not IT Staff or IT Admin. The server builds the value. The web never removes a field (OWASP API3:2023; FRM §XV). One schema keeps one contract test per viewer kind and no union on the web.
3. **Calendar days, computed on the server.** A bar has `start_date` and `end_date` as `YYYY-MM-DD` days in Asia/Jakarta, with the zone constant of ADR 0015 decision 4. The query window uses the same day type. A new boundary helper `zCalendarDate` accepts only a real calendar date (no time, no offset), because `zDate` reads a date as 00:00 UTC. The web copies no status rule and no zone rule (FA01).
4. **One ticket detail predicate in the shared package.** A pure function in `packages/shared/src/ticket/` answers "may this viewer open this ticket detail" from the role, the viewer's person id, and the ticket's requester and assignee. The ticket detail scope and the calendar `can_open` both call it, so the link never shows for a ticket that answers 404 or 403. S6 sets the IT Staff branch. If S6 already ships such a function at the S11 rebase, S11 reuses it and moves nothing.
5. **Bounded reads.** The window is at most 62 days (FRM §XIV). One answer holds at most 2 000 entries, and a denser window is refused with 422 `CALENDAR_TOO_MANY_ENTRIES`, not cut (S11 Q8, A2). A cut answer would make "+N lainnya" wrong. The candidate query takes the open shown tickets and the resolved tickets that can touch the window, in one query (D09), and reads at most 2 001 rows. Reaching that count refuses the read before any bar is computed (API4:2023).
6. **Role filters on the server.** The request type filter is for the IT Staff and the IT Admin, and "Tiket saya" is for the Requester (S11 Q3). A filter that the role does not have answers 403 `CALENDAR_FILTER_FORBIDDEN` before any ticket read.

## Consequences

- S11 has no migration unless the plan's `EXPLAIN` shows that the resolve column of S6 needs an index (data.md → Data rules).
- The S11 lock depends on the S6 and S8 contracts. `data.md` → "Facts read from other slices" is the checklist that `ARC` maps at the rebase. A missing fact blocks the lock.
- The ticket module changes one internal call: its detail scope uses the shared predicate. Behavior and wire stay the same, and the S2 and S5 tests prove it.
- `CALENDAR_LABEL` is a read value of the shared package with no Prisma enum. The parity check does not see it, and nothing stores it.
- The web marks the data stale after 60 seconds and reads again on focus, on reconnect, and on navigation (TanStack Query defaults). It does not poll. The read takes no lock.
- The IT Staff list of the filter is readable by every role with id and name only. The S1 person list stays IT Admin only.

## Revisit when

- The volume passes 1 000 tickets per month, or a window reaches the 2 000 cap in practice. Then add a summary per day or a smaller window.
- A non-ticket event (leave, meeting, shift) joins the calendar. Then the module owns data and needs a model.
- The company changes the field list of FRM §X. Then `detail` and the five public fields change together with this record.
- A later slice stores bar facts (for example an `assigned_at` column). Then the read uses the column and drops the history join.
