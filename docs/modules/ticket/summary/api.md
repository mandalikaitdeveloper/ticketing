# Ticket summary — API

After the contract lock, the source of truth is `@ticketing/shared` (`packages/shared/src/ticket/summary/`) and the route file in `apps/api/src/modules/application/ticket/summary/`. This file lists endpoints, permissions, and error cases. It does not copy Zod fields. Error envelope and codes: `apps/api/docs/ERROR_HANDLING.md`. Rules: [README](README.md). Screens: [ui.md](ui.md). Flows: [flow.md](flow.md). Decision record: `docs/architecture/0022-menu-counters-and-resolution-time.md`.

Base path: `/api/app/tickets`. Boundary names are `snake_case` and dates are ISO 8601 UTC (`apps/api/docs/CONVENTIONS.md`). The S7 route mounts before the ticket route `/:number`, so `counters` and `dashboard` never read as a ticket number. The four card paths share the prefix `/api/app/tickets/dashboard/` with the three S12 cards (S12 ADR 0020 decision 2). S7 adds its own route file; it edits no S12 file (flow.md → Ownership with S12).

## Gates

S7 adds no permission key (S1 BR11).

| Gate | Chain | Used by |
|---|---|---|
| Counter gate (new) | `authenticate`, `requireAnyPerm(ticketing:ticket:read-own, ticketing:ticket:read-assigned, ticketing:ticket:read-all)`, `validate("query", QueryTicketCountersSchema)`, then the service. The service finds the person row by the session `sub` (403 when none exists, as S5) | `GET /counters` |
| Dashboard gate (S5, S12) | `authenticate`, `requirePerm(ticketing:dashboard:read)`, `validate("query", QueryTicketDashboardSchema)` (the S12 schema, reused), then the service. No `bodyLimit`: a GET has no body | the four card endpoints |

Status: implemented (rbac, 2026-12-17). An `is_system` account passes both gates through `ticket:read-all` and `dashboard:read`, which are not actor keys. `ticket:read-own` and `ticket:read-assigned` are actor keys, so the bypass does not give them (rbac BR8). The service derives the counters from the key list (flow.md → Counter scope). A person with none of the three read keys gets 403 from `requireAnyPerm`, before any read. History: the gates used `ticketing:role:*` keys with `requireRole("it_admin")`; replaced by these keys.

## Endpoints

| Method | Path | Purpose (consumer) | Gate | Success | Errors | ACs | Status |
|---|---|---|---|---|---|---|---|
| GET | `/api/app/tickets/counters` | The counters of the viewer's menu entries (ui.md → Sidebar counters: Counter load, the three counters) | Counter gate | 200 | 401, 403, 422 | AC1 to AC13 | planned |
| GET | `/api/app/tickets/dashboard/status-counts` | The ticket count per status and the total (ui.md → Dasbor IT: Card Jumlah per Status, Muat Ulang) | Dashboard gate | 200 | 401, 403, 422 | AC14, AC15, AC18, AC19, AC21 | planned |
| GET | `/api/app/tickets/dashboard/priority-counts` | The ticket count per priority, with no priority as one row, and the total (ui.md → Dasbor IT: Card Jumlah per Prioritas, Muat Ulang) | Dashboard gate | 200 | 401, 403, 422 | AC16, AC18, AC19, AC21 | planned |
| GET | `/api/app/tickets/dashboard/category-counts` | The ticket count per category and the total (ui.md → Dasbor IT: Card Jumlah per Kategori, Muat Ulang) | Dashboard gate | 200 | 401, 403, 422 | AC17, AC18, AC19, AC21 | planned |
| GET | `/api/app/tickets/dashboard/resolution-time` | The average resolution time over the last 30 days, in total and per priority, with the ticket counts (ui.md → Dasbor IT: Card Rata-rata Waktu Selesai, Muat Ulang) | Dashboard gate | 200 | 401, 403, 422 | AC18, AC19, AC21, AC24 to AC32 | planned |

No S7 endpoint writes. None writes the activity log (R002 covers POST, PUT, PATCH, and DELETE only) (BR19, AC23).

## Request and answer shapes (names only)

| Endpoint | Request | Answer |
|---|---|---|
| `GET /counters` | query: none | `my_tickets`, `worklist`, `assignment_queue`: each a whole number (0 or more) or null; `generated_at` |
| `GET /dashboard/status-counts` | query: none | `items`: exactly 7, one per value of `TICKET_STATUS` in its order, each `status`, `count`; `total`; `generated_at` |
| `GET /dashboard/priority-counts` | query: none | `items`: exactly 4, in the order `high`, `medium`, `low`, null, each `priority` (a `TICKET_PRIORITY` value or null), `count`; `total`; `generated_at` |
| `GET /dashboard/category-counts` | query: none | `items`: each `category` (`id`, `name`, `is_active`), `count`; `total`; `generated_at` |
| `GET /dashboard/resolution-time` | query: none | `overall` (`average_minutes`, `ticket_count`); `by_priority`: exactly 3, in the order `high`, `medium`, `low`, each `priority`, `average_minutes`, `ticket_count`; `period_start`; `generated_at` |

- `QueryTicketCountersSchema` (new) and `QueryTicketDashboardSchema` (S12, `packages/shared/src/ticket/dashboard/dashboard.schema.ts`, reused for the four cards) are strict empty objects. Any parameter gives 422 (AB2, AC13).
- A counter is null when the viewer does not see its entry (BR8, flow.md → Counter scope). The keys never change, so the strict answer has one shape for every viewer.
- Every answer schema is `.strict()` and is a DTO mapped from rows (H04). No answer holds a person, a ticket number, a title, a requester, or an email (BR17, AB5).
- `count`, `total`, and `ticket_count` are whole numbers, 0 or more. In each count card, the sum of `count` equals `total` (BR11 to BR13).
- `average_minutes` is a whole number, 0 or more, or null when its `ticket_count` is 0. It is the mean of the per-ticket seconds divided by 60, rounded half up (BR16, flow.md → Time).
- `generated_at` is the server time `now` that the service used for every comparison of that answer. `period_start` is `generated_at` minus 30 days of 24 hours.
- The shared schemas follow H01. The plan names the files and exports at the contract lock.

## Order of rows

| Endpoint | Order | Rows |
|---|---|---|
| `status-counts` | the order of `TICKET_STATUS` (`new`, `in_progress`, `waiting_requester`, `resolved`, `closed`, `rejected`, `cancelled`) | exactly 7, zeros included |
| `priority-counts` | `high`, `medium`, `low`, null | exactly 4, zeros included |
| `category-counts` | `sort_order` ascending, then `name` ascending, then `id` ascending (the order of the S8 settings) | each category with at least one ticket, and each active category with none (BR13) |
| `resolution-time` | `high`, `medium`, `low` in `by_priority` | exactly 3 |

No `sortBy` and no paging (D05 has no dynamic sort; D10 does not apply to a fixed-size answer). The category answer is bounded by the category table, which S8 settings keep short.

## Error codes

S7 adds no code. 401 (no session), 403 `FORBIDDEN` (none of the three read keys on the counter gate; no `dashboard:read` on the card gate; no person row), 422 `VALIDATION_ERROR` (any query parameter), and 429 (global limiter). No 404 exists: the endpoints read no single object.

## Rate limit

No S7 route skips the global limiter (S15, S2 BR31). The counter poll costs one request per minute per visible tab (BR6). One page load of "Dasbor IT" costs four S7 reads and three S12 reads. Each read is one SQL statement with a bounded answer (S22, flow.md → Reads).

## Contract changes

| Date | Change | Breaking (H06) | Plan |
|---|---|---|---|
| 2026-12-16 | Add 5 endpoints under `/api/app/tickets` (`/counters` and four under `/dashboard/`), 1 query schema (the cards reuse the S12 `QueryTicketDashboardSchema`), and 5 answer schemas with their DTOs | no (additive) | planned (`docs/plans/2026-12-16-ticket-dashboard.md`) |
| 2026-12-16 | Migration `ticket_dashboard`: index `tickets (resolved_at)` (data.md) | no (index only) | planned (`docs/plans/2026-12-16-ticket-dashboard.md`) |
