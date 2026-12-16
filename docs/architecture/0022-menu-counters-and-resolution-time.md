# 0022 Menu counters and the resolution-time read

Status: Accepted (2026-12-16, start bundle of the plan `docs/plans/2026-12-16-ticket-dashboard.md`; design of slice S7 `ticket-dashboard`, `docs/modules/ticket/summary/`). Builds on 0012 (role derivation), 0016 (worker key, `close_allowed_at`), and 0020 (dashboard read model).

## Context

Slice S7 adds a counter to three menu entries and four count cards to the page "Dasbor IT" (F-22, F-25). Three questions are open after ADR 0020:

- Every role reads a counter, but each role sees other entries. How does one request answer every role without a leak of another role's count (README BR7, BR8)?
- The average resolution time subtracts the time that a ticket waited for the Requester (SA draft KPI-05, BR15). S6 keeps only the current wait in `waiting_since` and clears it at T10.
- S7 and S12 share the page and the API prefix `/api/app/tickets/dashboard/`. Both slices run in parallel.

## Decision

1. **One counter endpoint with fixed keys.** `GET /api/app/tickets/counters` answers `my_tickets`, `worklist`, and `assignment_queue`. A counter is null when the viewer does not see its entry. The scope comes from the session only: `deriveRole` for the Requester and the IT Admin, `holdsItStaffKey` for the worklist. The query is a strict empty object. One strict shape serves every role (H06, L034), and a null counter costs no read.
2. **The counter rule follows the entry rule.** The condition of each counter equals the gate of its menu entry (S2, S5, S6). One test compares them.
3. **The waiting time comes from the history.** The waiting periods are the pairs of `info_requested` and `answered` history rows of the ticket. The read pairs them with a window function in one statement. No column stores the total.
4. **The S7 cards follow ADR 0020.** One endpoint per card under `/api/app/tickets/dashboard/`, computed at the read, one server `now` per request as `generated_at`, the first assignment from the earliest `assigned` row.
5. **S7 has its own leaf.** The backend leaf is `ticket/summary/`, the contract folder is `packages/shared/src/ticket/summary/`. S7 edits no S12 file. The slice that builds first creates the page and the menu entry "Dasbor IT"; the other adds its blocks (S12 plan N11).
6. **One index for the 30-day read.** `tickets (resolved_at)`. The counters reuse the S2 and S5 indexes.

## Consequences

- The sidebar sends one small request per minute per visible tab, beside the S9 bell poll. The global limiter allows 100 requests per 15 seconds per client in production (`apps/api/src/app.ts:80-84`).
- A null counter tells a client only that its entry is hidden, which the menu already shows.
- The `worklist` counter changes with time alone at `close_allowed_at`. The 60-second poll shows the change within a minute.
- The resolution-time read joins the history of each resolved ticket of 30 days. The history of one ticket is short, and the unique `(ticket_number, version)` serves it. The plan records one `EXPLAIN`.
- A slice that adds a new way out of `waiting_requester` without an `answered` row (S10 T15) adds a ticket with no `resolved_at`, so the read skips it. A future path that resolves from `waiting_requester` would leave an open period; the read must then end the period at `resolved_at`.

## Rejected options

- **One counter endpoint per entry.** Three requests per poll, and each needs its own gate. The client asks for counters it cannot show.
- **Optional keys in the counter answer.** The answer shape differs per role, and a strict schema with optional keys hides a missing counter bug.
- **A stored waiting total on `tickets`, written at T10.** A new writer in the S6 code and a backfill. The history already holds every period (D13: one source of truth).
- **Counters in the `me` module.** `GET /api/app/me` is the session identity of S1. It would import ticket reads into `me` and change a strict answer that every page reads.
- **S7 endpoints in the S12 route file.** Two parallel slices edit one file. A separate leaf mounts on the same prefix with no conflict.

## Revisit when

- A new status or a new transition changes who must act on a ticket. Then the counter filters change with the entry rules.
- The office adopts working hours. Then the resolution time uses the working-time module of 0015 (README A1).
- The volume makes the 30-day read slow (an `EXPLAIN` over the S22 bound). Then a stored waiting total replaces decision 3.
- S10 or a later slice resolves a ticket from `waiting_requester`.
