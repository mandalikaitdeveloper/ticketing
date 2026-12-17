# IT work calendar — API

After the contract lock, the source of truth is `@ticketing/shared` (`packages/shared/src/it-calendar/`, `packages/shared/src/lib/boundary.ts`, `packages/shared/src/enums.ts`) and the route files in `apps/api/src/modules/application/it-calendar/`. This file lists endpoints, permissions, and error cases. It does not copy Zod fields. Error envelope and codes: `apps/api/docs/ERROR_HANDLING.md`. Rules: [README](README.md). Screens: [ui.md](ui.md). Flows: [flow.md](flow.md). Decision record: [ADR 0019](../../architecture/0019-it-work-calendar-read.md).

Base path: `/api/app/it-calendar`. Boundary names are `snake_case`. Times are ISO 8601 UTC (`apps/api/docs/CONVENTIONS.md`). Calendar days are `YYYY-MM-DD` dates in Asia/Jakarta (ADR 0019 decision 3).

## Gate

S11 adds no permission key (S1 BR11).

| Gate | Chain, in this order | Used by |
|---|---|---|
| Calendar gate | `authenticate`, `requirePerm(calendar:read)`, `validate("query", ...)` (strict), then the service. The service finds the person row by the session `sub` (403 when none exists) | both endpoints |

An `is_system` account passes `requirePerm` for `ticketing:calendar:read`, because the key is not an actor key (rbac BR8). An account without `ticketing:calendar:read` and without `is_system` gets 403 before the query is read (AC2).

## Endpoints

| Method | Path | Purpose (consumer) | Gate | Success | Errors | ACs | Status |
|---|---|---|---|---|---|---|---|
| GET | `/api/app/it-calendar/entries` | The bars and the holidays of one window, filtered for the viewer (ui.md → Kalender IT: Staf IT select, Keterangan select, Jenis Permintaan select, Tiket Saya switch, Bar, Day cell, +N lainnya, Empty state, Error state, Too many entries state; Summary dialog; Day dialog) | Calendar gate | 200 | 401, 403, 422 | AC1 to AC29, AC41 to AC47 | planned |
| GET | `/api/app/it-calendar/it-staff` | The options of the IT Staff filter, for every holder of `ticketing:calendar:read` (ui.md → Kalender IT: Staf IT select) | Calendar gate | 200 | 401, 403 | AC28 | planned |

Why a read of its own and not the S5 queue or the S1 person list: both are IT Admin only and send fields that a Requester may not see (README weak point 7, BR9). Why two endpoints: the staff options do not depend on the window and change rarely, so the web caches them longer (ui.md → List loading mode). Both reads have one consumer each.

No write endpoint exists (BR2). A target changes through the S5 endpoint `POST /api/app/tickets/:number/change-priority`.

## Request and answer shapes (names only)

| Endpoint | Request | Answer |
|---|---|---|
| `GET /it-calendar/entries` | query `from`, `to` (calendar dates); optional `staff_id` (a person id), `label` (one calendar label), `type` (one request type), `mine` (`zQueryBool`). Strict: another key gives 422 | `entries` and `holidays`. An entry names `title`, `department` (`slug`, `display_name`) or null, `assignee` (`id`, `name`), `label`, `start_date`, `end_date`, `can_open`, and `detail`. `detail` is `number`, `priority`, `is_overdue` for the Requester of the ticket, the IT Staff, and the IT Admin, and null for every other viewer. A holiday names `date` and `name` |
| `GET /it-calendar/it-staff` | none | `items`: `id`, `name`, ordered by `name` |

The calendar label is a new shared constant `CALENDAR_LABEL` in `packages/shared/src/it-calendar/it-calendar.schema.ts`, beside its schema, as S6 placed `TICKET_TARGET_MARK` (S6 data.md → Enums): `scheduled` (Dijadwalkan), `in_progress` (Dikerjakan), `waiting_requester` (Menunggu Pemohon), `done` (Selesai). It is a read value only. No Prisma enum holds it, so the parity check does not list it.

An entry has no field for the description, a reply, an attachment, the type, the requester, the target time, or a status code (BR9). `can_open` and `detail` are computed per viewer (flow.md → Viewer filter). A test parses each answer with the shared response schema, for a Requester on another person's ticket and for an IT Staff (AB1).

## Query rules

| Param | Rule | Error |
|---|---|---|
| `from`, `to` | Required. A real calendar date `YYYY-MM-DD`. `to` is not before `from`. At most 62 days, both ends included (BR8) | 422 `VALIDATION_ERROR` |
| `staff_id` | A UUID. It filters by the assignee of the ticket only. An id with no assigned ticket in the window gives an empty answer, not an error. A former IT Staff (no `ticketing:ticket:work`) who still holds an open ticket shows that ticket. The `it-staff` list offers current IT Staff only | 422 for a value that is not a UUID |
| `label` | One value of `CALENDAR_LABEL` | 422 |
| `type` | One value of `TICKET_TYPE`. Only with `ticketing:ticket:read-assigned` or `ticketing:ticket:read-all` (BR11) | 422 for an unknown value; 403 `CALENDAR_FILTER_FORBIDDEN` from a Requester |
| `mine` | `true` or `false`. `true` only with `ticketing:ticket:read-own` (BR11) | 422 for another value; 403 `CALENDAR_FILTER_FORBIDDEN` from the IT Staff or the IT Admin |

## Error cases

| Status | `code` | When | Status |
|---|---|---|---|
| 401 | `UNAUTHORIZED` | No session or an ended session | planned |
| 403 | `FORBIDDEN` | No `ticketing:calendar:read` and no `is_system`; or no person row for the session | planned |
| 403 | `CALENDAR_FILTER_FORBIDDEN` | A filter that the keys do not allow: `type` without `ticketing:ticket:read-assigned` or `ticketing:ticket:read-all`, `mine=true` without `ticketing:ticket:read-own` (rbac BR14; AC26, AC27, AB2) | planned |
| 422 | `VALIDATION_ERROR` | A query value or key that the strict schema refuses; a window over 62 days or with `to` before `from` (AC16, AB3, AB6) | planned |
| 422 | `CALENDAR_TOO_MANY_ENTRIES` | The candidate query of the window reaches 2 001 rows after the filters (BR21, AC41, AB8; data.md → Data rules) | planned |

The 403 of a filter comes after the query validation and before any ticket read. So the answer never tells a Requester whether an access request exists (AB2).

## Contract changes

| Date | Change | Breaking (H06) | Plan |
|---|---|---|---|
| 2026-12-16 | New: `packages/shared/src/it-calendar/` with the query and answer schemas of both endpoints, and `CALENDAR_LABEL` in the same file | no (additive) | plan of S11 (`feature-plan` writes the path) |
| 2026-12-16 | Reused: the date-only boundary helper `zCalendarDate` that S8 shipped in `packages/shared/src/lib/boundary.ts` (ADR 0019 decision 3; S8 ADR 0017). No change | no | same |
| 2026-12-16 | New: the pure ticket detail predicate in `packages/shared/src/ticket/ticket-access.ts` (ADR 0019 decision 4; S6 ships none). The ticket service calls it in place of its own scope branch, with no change of behavior | no (no wire change) | same |
