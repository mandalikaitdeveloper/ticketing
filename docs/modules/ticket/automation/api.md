# Ticket waiting automation — API

After the contract lock, the source of truth is `@ticketing/shared` (`packages/shared/src/ticket/`, `packages/shared/src/notification/`, `packages/shared/src/enums.ts`) and the route files in `apps/api/src/modules/application/ticket/`. This file lists endpoints, gates, and error cases. It does not copy Zod fields. Error envelope and codes: `apps/api/docs/ERROR_HANDLING.md`. Rules: [README](README.md). Screens: [ui.md](ui.md). Flows: [flow.md](flow.md). Base endpoints: [`../api.md`](../api.md) (S2), [`../assignment/api.md`](../assignment/api.md) (S5), `../work/api.md` (S6), `../../notification/api.md` (S9). Decision record: [ADR 0021](../../../architecture/0021-ticket-waiting-automation.md).

Base path: `/api/app/tickets`. Boundary names are `snake_case` and dates are ISO 8601 UTC. The ticket is named by its `number` in every path (L048).

## Gates

S10 adds no gate. It uses the S6 close gate (status: implemented, rbac 2026-12-17): `authenticate`, `requireAnyPerm(ticket:close-assigned, ticket:close-all)`, `bodyLimit`, `validate(...)`, then the service. `ticket:close-all` closes any ticket. `ticket:close-assigned` closes only as the assignee; another ticket is out of scope (404, rbac BR5). A person with neither key gets 403 before any row read. An `is_system` account passes `ticket:close-all` (non-actor key). The reads keep the S6 ticket reader gate. History: the gate used `ticketing:role:it-staff` and `ticketing:role:it-admin` with `requireRole`; replaced by these keys.

## Endpoints

| Method | Path | Purpose (consumer) | Gate | Success | Errors | ACs | Status |
|---|---|---|---|---|---|---|---|
| POST | `/api/app/tickets/:number/close-without-response` | Close a `waiting_requester` ticket with a reason after the close moment (T15) (ui.md → Tutup Tanpa Tanggapan dialog: Tutup Tiket). Writes the activity log `UPDATE` | S6 close gate | 200 | 401, 403, 404, 409, 413, 422 | AC19 to AC25, AC32 | planned |
| GET | `/api/app/tickets/:number` | **changed.** The answer gains `priority_drop_at`, `no_response_close_at`, `no_response_close_open`, `close_open`, and `close_reason`. `allowed_actions` gains `close_without_response` (ui.md → ticket detail: Page data, header, Alert, Key facts, Ditutup tanpa tanggapan) | S6 ticket reader gate | 200 | 401, 403, 404, 422 | AC26, AC27, AC34 | planned (changed) |
| GET | `/api/app/tickets/:number/changes` | **changed.** Two new change types. `actor` is null for an automatic change (ui.md → ticket detail: Riwayat) | S6 ticket reader gate | 200 | 401, 403, 404, 422 | AC8, AC20 | planned (changed) |
| GET | `/api/app/tickets/worklist` | **changed S6.** An item gains `no_response_close_at`, `no_response_close_open`, `close_open`; `allowed_actions` may hold `close_without_response` (ui.md → Antrean Saya: Row menu) | S6 worker gate | 200 | 401, 403, 422 | AC35 | planned (changed) |
| GET | `/api/app/tickets/assignments` | **changed S5.** An item gains the same three fields and action (ui.md → Penugasan Tiket: Row menu) | `ticketing:ticket:read-all` | 200 | 401, 403, 422 | AC35 | planned (changed) |
| GET | `/api/app/notifications` | **changed S9.** An item may have the types `priority_reminder`, `priority_dropped`, `ticket_closed_no_response` (ui.md → Bell panel) | S9 notification gate | 200 | 401, 403, 422 | AC7, AC8, AC25 | planned (changed) |

Behavior changes without a shape change, on routes of other slices:

| Route | Change | Rule |
|---|---|---|
| `POST /tickets/:number/request-info` (S6 T9) | Stores the reminder, drop, and close moments | BR2, BR3, BR13 |
| `POST /tickets/:number/replies` (S6 T10 branch) | Clears the moments and the drop flag; notifies every IT Admin after a drop in this wait | BR9, BR12 |
| `POST /tickets/:number/change-priority` (S5 F-14) | Keeps, clears, or sets the moments while `waiting_requester` | BR11 |
| Every ticket service of S5, S6, S8, S9 that reads "now" | Reads `businessNow()` | BR22 |

## Request and answer shapes (names only)

| Endpoint | Request | Answer |
|---|---|---|
| `POST /tickets/:number/close-without-response` | JSON `reason`, `version` | the detail of the ticket |
| `GET /tickets/:number` | param `number` | the S6 detail, plus `priority_drop_at` (or null), `no_response_close_at` (or null), `no_response_close_open` (boolean), `close_open` (boolean), `close_reason` (or null) |
| `GET /tickets/:number/changes` | as S2 | as S2; `actor` is `{ name }` or null; `type` may be `priority_dropped` or `closed_no_response` |
| `GET /tickets/worklist`, `GET /tickets/assignments` | as S6, S5 | each item also names `no_response_close_at`, `no_response_close_open`, `close_open` |

- The close request schema is strict. A key that the schema does not name gives 422 (AB4). `reason` is 1 to 1000 characters after trim; the shared schema reuses the S5 reject reason rule, so the limit lives in one place. `version` is required. No `idempotency_key`: the version is the guard (S5, S6 close rule).
- `priority_drop_at` is `next_priority_drop_at` of the row. `no_response_close_at` is the stored close moment. Both are null outside `waiting_requester`.
- `no_response_close_open` is true when the status is `waiting_requester`, the close moment is set, and `businessNow()` ≥ the close moment. `close_open` is true when the status is `resolved` and `businessNow()` ≥ `close_allowed_at`. Each is computed once per request with one `now` (BR24).
- `close_reason` is the `reason` of the latest `closed_no_response` change. It is null unless the status is `closed` and that change exists.
- The answers never name `wait_priority_dropped`, `priority_reminder_at`, or `waiting_since` (H04). The reminder moment is internal: no screen shows it.
- The authority fields are server values: status, priority, version, actor, every moment, and the open flags (BR23).

## Error codes

S10 adds one code: 409 `RESPONSE_WAIT_ACTIVE`, for a close without a response before the close moment. Order of the 409 codes: `STALE_VERSION`, then `INVALID_STATUS_TRANSITION`, then `RESPONSE_WAIT_ACTIVE` (flow.md → Order of checks).

- 404: no ticket with this number, or a ticket not assigned to the person, when the person holds `ticketing:ticket:close-assigned` only (S05).
- 403: a person without `ticketing:ticket:close-assigned` or `ticketing:ticket:close-all` on the close route (gate).
- 422: a reason that is empty after trim or longer than 1000 characters, an unknown key, or a version that is not a whole number of at least 1.
- 413: a body over 32 KiB.

## Rate limit

The close route uses the global limiter (S15). The job has no HTTP surface.

## Contract changes

| Date | Change | Breaking (H06) | Plan |
|---|---|---|---|
| 2026-12-16 | Add `POST /tickets/:number/close-without-response`, `RequestTicketCloseNoResponseSchema`, the error code `RESPONSE_WAIT_ACTIVE`, and the action `close_without_response` in `TICKET_ACTIONS` | no (additive; the web narrowings of `TICKET_ACTIONS` are grepped, L115) | planned (`docs/plans/2026-12-16-ticket-waiting-automation.md`) |
| 2026-12-16 | `TICKET_CHANGE_TYPE` gains `priority_dropped`, `closed_no_response`. `NOTIFICATION_TYPE` gains `priority_reminder`, `priority_dropped`, `ticket_closed_no_response` | no (members of a union; the web keeps the S9 fallback text) | planned |
| 2026-12-16 | `.strict()` answers gain fields: the detail (`priority_drop_at`, `no_response_close_at`, `no_response_close_open`, `close_open`, `close_reason`), the worklist item and the assignment item (`no_response_close_at`, `no_response_close_open`, `close_open`) | no in effect: no release exists before S7, and the web changes in the same slice (L034, as S5 and S6) | planned |
| 2026-12-16 | The change item `actor` becomes nullable | yes for a reader that assumes a name; the only reader is the web history row, which S10 changes in the same slice (ui.md → Riwayat) | planned |
