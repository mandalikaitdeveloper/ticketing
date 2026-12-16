# 0020 Dashboard read model and the late predicate

Status: Accepted (2026-12-16, start bundle of the plan `docs/plans/2026-12-16-ticket-dashboard-cards.md`; design of slice S12 `ticket-dashboard-cards`, `docs/modules/ticket/dashboard/`). Builds on 0013 (history table) and 0015 (time zone, `now` as an argument).

## Context

Slice S12 adds the page "Dasbor IT" with three cards: the late tickets, the load of each IT Staff, and the first-response average (FRM-IT-03 §XVII, F-26). Slice S7 adds the existing dashboard cards to the same page later. Slice S6 shows a "Lewat target" mark on the ticket detail and records the first response. Three questions cross these slices:

- Is a dashboard number stored and updated, or computed at the read?
- Does one rule decide "late", or does each slice write its own?
- Where does the time of the first assignment come from? S5 did not take the FRM column `assigned_at`.

FRM-IT-03 §XIV names one endpoint `GET /api/dashboard`. Response schemas in this repo are `.strict()`, and a key added to a strict answer breaks a client that parses it (H06, L034).

## Decision

1. **Computed at the read.** Every dashboard number comes from the current rows at the moment of the request. No counter, flag, snapshot, or job exists. The late state changes with time alone, so a stored flag would need a schedule to stay true.
2. **One endpoint per card.** `GET /api/app/tickets/dashboard/late`, `/workload`, and `/first-response`. Each answer is strict and small. A later card is a new endpoint, so no strict answer grows. Each card loads and fails on its own.
3. **One late predicate.** A ticket is late when its status is in `TICKET_LATE_STATUSES` (`new`, `in_progress`, in `@ticketing/shared`) and its `target_at` is earlier than `now`. For one ticket, the S6 function `targetMark(ticket, now)` in the ticket module states it: its result `overdue` for `new` with an assignee or `in_progress` is this rule (ADR 0016 decision 6; found at the S12 lock check). S12 writes no second function. The SQL reads use the constant, and one test proves that the constant and `targetMark` agree. Equal to `now` is not late (FRM-IT-03 WB-08).
4. **The server owns the clock.** The controller takes `now` once per request. The service compares with it and returns it as `generated_at`. The answer carries `late_minutes` and `average_minutes`. The web formats and computes no time. Tests pass `now` (as 0015).
5. **First assignment from the history.** The time of the first assignment is the earliest `created_at` of the `assigned` rows of the ticket in `ticket_changes`. S5 writes at most one such row per ticket, because assign needs a ticket with no assignee and no action clears an assignee. No `assigned_at` column is added, so no backfill and no new writer in S5 are needed.
6. **First response from S6.** The first-response time is `tickets.first_responded_at`, written by S6 as FRM-IT-03 §XV says. S12 does not define it. The S12 contract lock follows the S6 lock and checks the column and the target move of T10 first (`docs/modules/ticket/dashboard/flow.md` → Contract lock check).
7. **Indexes for the two range reads.** `tickets (status, target_at)` for the late read: the S9 migration `ticket_notification` already declares it, and S12 reuses it. `tickets (first_responded_at)` for the 30-day read: S6 declares none, so the S12 migration adds it.

## Consequences

- Three requests when the page opens. Each is one SQL statement with a bounded answer. A page with many cards later still costs one small read per card.
- The numbers are always current, and a page that stays open goes stale. The page shows `generated_at` and loads again on focus (README BR11).
- The late rule cannot drift between the dashboard and the detail mark, because both read one constant and one function.
- The average depends on the S6 write rule. A wrong S6 writer gives a wrong average, and S12 tests only the read.
- The workload counts by the current assignee. A reassign moves the counts. This is the usual service desk view.
- An index on `tickets` costs a little on each ticket write. The table is small for a service desk.

## Revisit when

- A slice clears an assignee, or writes a second `assigned` row for one ticket. Then the first assignment time needs its own column (decision 5).
- The volume makes a read slow (an `EXPLAIN` over the S22 bound). Then a stored aggregate with a refresh job replaces decision 1 for that card.
- The office adopts working hours or a holiday-aware late time. Then `late_minutes` uses the working-time module of 0015.
- A deployment needs a per-staff first-response average. Then a new endpoint, not a new key in the current answer (decision 2).
