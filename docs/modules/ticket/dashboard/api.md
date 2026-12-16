# Ticket dashboard cards — API

After the contract lock, the source of truth is `@ticketing/shared` (`packages/shared/src/ticket/dashboard/`, `packages/shared/src/enums.ts`) and the route file in `apps/api/src/modules/application/ticket/dashboard/`. This file lists endpoints, permissions, and error cases. It does not copy Zod fields. Error envelope and codes: `apps/api/docs/ERROR_HANDLING.md`. Rules: [README](README.md). Screen: [ui.md](ui.md). Flows: [flow.md](flow.md). Decision record: `docs/architecture/0020-dashboard-read-model-and-late-predicate.md`.

Base path: `/api/app/tickets/dashboard`. Boundary names are `snake_case` and dates are ISO 8601 UTC (`apps/api/docs/CONVENTIONS.md`). The dashboard route mounts before the ticket route `/:number`, so `dashboard` never reads as a ticket number.

## Gate

S12 adds no permission key (S1 BR11). Every S12 endpoint runs the IT Admin gate of S5 (`docs/modules/ticket/assignment/api.md` → Gates) without `bodyLimit`, because a GET has no body:

`authenticate`, `requirePerm(ticketing:role:it-admin)`, `requireRole("it_admin")`, `validate("query", QueryTicketDashboardSchema)`, then the service.

An `is_system` account without a role key passes, because its derived role is IT Admin (S1 BR14). The role check runs before any read (AB1).

## Endpoints

| Method | Path | Purpose (consumer) | Gate | Success | Errors | ACs | Status |
|---|---|---|---|---|---|---|---|
| GET | `/api/app/tickets/dashboard/late` | The count of late tickets and the five that are late the longest (ui.md → Dasbor IT: Tile Lewat Target, List Lewat Target, Muat Ulang) | IT Admin gate | 200 | 401, 403, 422 | AC1 to AC3, AC5 to AC9, AC18, AC22, AC23, AC24 | planned |
| GET | `/api/app/tickets/dashboard/workload` | One row per IT Staff and per other assignee of an open ticket, with the open and late counts (ui.md → Dasbor IT: Tile Beban Kerja Staf, List Beban Kerja Staf, Muat Ulang) | IT Admin gate | 200 | 401, 403, 422 | AC10, AC11, AC12, AC24 | planned |
| GET | `/api/app/tickets/dashboard/first-response` | The first-response average over the last 30 days and its ticket count (ui.md → Dasbor IT: Tile Rata-rata Respons Pertama, Muat Ulang) | IT Admin gate | 200 | 401, 403, 422 | AC13 to AC17, AC24, AC26 | planned |

No S12 endpoint writes. None writes the activity log (R002 covers POST, PUT, PATCH, and DELETE only) (BR12, AC20).

Why one endpoint for each card and not one `GET /dashboard` as FRM-IT-03 §XIV names: S7 adds its cards to the same page later. A new card is then a new endpoint, and no `.strict()` answer gains a key (H06, L034). Each card also loads and fails on its own, which the States table of `ui.md` needs. The cost is three requests when the page opens. All three run in parallel and are small.

## Request and answer shapes (names only)

| Endpoint | Request | Answer |
|---|---|---|
| `GET /dashboard/late` | query: none | `count` (whole number, 0 or more); `items`: at most 5, each `number`, `title`, `target_at`, `late_minutes` (whole number, 0 or more), `assignee` (`id`, `name`); `generated_at` |
| `GET /dashboard/workload` | query: none | `items`: each `person` (`id`, `name`), `is_it_staff` (boolean), `open_count`, `late_count` (whole numbers, 0 or more); `generated_at` |
| `GET /dashboard/first-response` | query: none | `average_minutes` (whole number, 0 or more, or null when `ticket_count` is 0); `ticket_count` (whole number, 0 or more); `period_start`; `generated_at` |

- The query schema `QueryTicketDashboardSchema` is a strict empty object. Any parameter gives 422 (AB2).
- Every answer schema is `.strict()` and is a DTO mapped from rows (H04). It holds no `email`, no `sub`, no key flag other than `is_it_staff`, no requester, no description, and no priority (BR13, A6, AB3).
- `generated_at` is the server time `now` that the service used for every comparison of that answer (flow.md → Time). `period_start` is `generated_at` minus 30 days of 24 hours.
- `late_minutes` is the whole minutes of `generated_at` minus `target_at`, rounded down. A late ticket has a target earlier than `now`, so the value is at least 0. A value of 0 is possible when the ticket is late by less than one minute, and the web then shows "0 menit".
- `average_minutes` is the mean of the per-ticket minutes, rounded half up to a whole number. A per-ticket value below 0 counts as 0 (BR8, Q9).
- `assignee` of a late row is never null: a late ticket has a target, and the CHECK `tickets_assignment_complete` gives it an assignee (S5 data.md).
- The shared schemas follow H01. The plan names the files and exports at the contract lock.

## Order of rows

| Endpoint | Order | Rows |
|---|---|---|
| `late` | `target_at` ascending, then `number` ascending (BR4) | at most 5; `count` is the total |
| `workload` | `open_count` descending, then `late_count` descending, then `name` ascending, then `id` ascending (BR7, A2; the `id` makes the order stable) | all rows. The bound is the IT team: every person with `holds_it_staff_key`, plus each other assignee of an open ticket (README A7) |

No `sortBy` and no paging (D05 has no dynamic sort; D10 does not apply to a fixed-size answer).

## Error codes

S12 adds no code. 401 (no session), 403 `FORBIDDEN` (not the role IT Admin), 422 `VALIDATION_ERROR` (any query parameter), and 429 (global limiter). No 404 exists: the endpoints read no single object.

## Rate limit

No S12 route skips the global limiter (S15, S2 BR31). One page load costs three reads. Each read is one or two SQL statements with a bounded answer (S22, flow.md → Reads).

## Contract changes

| Date | Change | Breaking (H06) | Plan |
|---|---|---|---|
| 2026-12-16 | Add 3 endpoints under `/api/app/tickets/dashboard`, the query schema `QueryTicketDashboardSchema`, and 3 answer schemas with their DTOs | no (additive) | planned (`docs/plans/2026-12-16-ticket-dashboard-cards.md`) |
| 2026-12-16 | Add the constant `TICKET_LATE_STATUSES` (`new`, `in_progress`) to `packages/shared/src/enums.ts`. Not a Prisma enum, so `check:parity` does not read it | no (additive) | planned (`docs/plans/2026-12-16-ticket-dashboard-cards.md`) |
| 2026-12-16 | Migration `ticket_dashboard_cards`: index `tickets (status, target_at)`, and index `tickets (first_responded_at)` when the S6 lock has none (data.md) | no (index only) | planned (`docs/plans/2026-12-16-ticket-dashboard-cards.md`) |
