# Notification — API

After the contract lock, the source of truth is `@ticketing/shared` (`packages/shared/src/ticket/notification/`, `packages/shared/src/enums.ts`) and the route file in `apps/api/src/modules/application/ticket/notification/`. This file lists endpoints, permissions, and error cases. It does not copy Zod fields. Error envelope and codes: `apps/api/docs/ERROR_HANDLING.md`. Rules: [README](README.md). Screens: [ui.md](ui.md). Flows: [flow.md](flow.md).

Base path: `/api/app/notifications` (FRM-IT-03 §XIV names `/api/notifications`; the repo mounts every app route under `/api/app`). Boundary names are `snake_case` and dates are ISO 8601 UTC (`apps/api/docs/CONVENTIONS.md`). `app.routes.ts` mounts the route file of `ticket/notification/`.

## Gate

S9 adds no permission key (S1 BR11).

| Gate | Chain, in this order | Used by |
|---|---|---|
| Notification gate | `authenticate`, `requirePerm(notification:read)`, `bodyLimit` (the seen route), `validate(...)`, then the service. The service finds the person row by the session `sub` (403 when none exists) and scopes every read and write by `recipient_id` | every endpoint below |

Status: implemented (rbac, 2026-12-17). All three presets hold `ticketing:notification:read`, so every person with a Jabatan uses the bell (BR10). An `is_system` account passes (non-actor key) and has a person row (S5 Q4b). A person without `ticketing:notification:read` and without `is_system` gets 403 before any row read (AB2). History: the gate was `requireAnyPerm` of the three `ticketing:role:*` keys; replaced by `ticketing:notification:read`.

## Endpoints

| Method | Path | Purpose (consumer) | Gate | Success | Errors | ACs | Status |
|---|---|---|---|---|---|---|---|
| GET | `/api/app/notifications` | The 20 latest own notifications and the unseen count (ui.md → Bell: Count badge; Notification panel: Item, Item list) | Notification gate | 200 | 401, 403 | AC27, AC28, AC32 to AC35, AC38 | planned |
| POST | `/api/app/notifications/seen` | Mark own notifications seen up to an id (ui.md → Notification panel: Panel open) | Notification gate | 200 | 401, 403, 413, 422 | AC29, AC30, AC37 | planned |
| POST | `/api/app/notifications/:id/read` | Mark one own notification read (ui.md → Notification panel: Item) | Notification gate | 200 | 401, 403, 404, 422 | AC31, AC37 | planned |

Not in S9: a full list with paging (user Q4), a delete route (BR20), and a "mark all read" route. No route writes a notification. Every write of a notification comes from a ticket service or a job (flow.md).

Why one read for the count and the list: FRM-IT-03 §XIV names one read: "Daftar terbaru dan jumlah yang belum dilihat". The answer is small (20 items and one number). One poll every 60 seconds keeps the count and the panel in step.

Why `up_to_id` on seen: the panel shows a list that the web read a moment before. A notification that arrives between that read and the seen request must stay unseen. The client sends the largest id it shows, and the server marks only rows with an id up to it (AC30). The id grows with each insert (data.md).

## Request and answer shapes (names only)

| Endpoint | Request | Answer |
|---|---|---|
| `GET /notifications` | no query | `items` (0 to 20, newest first) and `unseen_count` (whole number, 0 or more). An item names `id`, `type`, `audience`, `ticket` (`number`, `title`), `staff` (`id`, `name`) or null, `priority` (`high`, `medium`, `low`; the new level of a `priority_dropped` item, else null: BR23), `created_at`, `seen_at` or null, `read_at` or null |
| `POST /notifications/seen` | `up_to_id` (whole number, 1 or more) | `unseen_count` after the update |
| `POST /notifications/:id/read` | param `id` (whole number, 1 or more). No body | the item, in the shape of the list item |

- The seen request schema is strict. An unknown key gives 422 (AB4). The read route reads no body.
- `GET /notifications` takes no query. A query schema that is strict and empty refuses any parameter with 422 (S22).
- Every answer is a DTO mapped from rows (H04). It never names `recipient_id`, `dedupe_key`, `sub`, a key flag, or a permission list. The `staff` name is the current name (S1 A6).
- The ticket `title` is the current title, as typed. The web shows it as text (BR19).
- The server sets `seen_at` and `read_at` with its own clock (S10). The client never sends a time.
- The shared schemas follow H01. The plan names the files and exports at the contract lock.

## Order of checks

| Order | Check | Code |
|---|---|---|
| 1 | Session, key, body limit, schema | 401, 403, 413, 422 |
| 2 | A person row exists for the session `sub` | 403 |
| 3 | (read) The notification exists and its `recipient_id` is the person | 404 `NOTIFICATION_NOT_FOUND`, the same body for "missing" and "not yours" (BR18) |
| 4 | The update | 200 |

A read of an item that is already read answers 200 and changes nothing (BR13). A seen request with no unseen row up to `up_to_id` answers 200 with the current count. An `up_to_id` above the largest id of the person is valid: it marks every own row.

## Error codes

S9 adds one code: 404 `NOTIFICATION_NOT_FOUND`. The general codes apply: 401, 403, 413 `PAYLOAD_TOO_LARGE`, 422 `VALIDATION_ERROR`, and 429. The plan adds the code to `apps/api/docs/ERROR_HANDLING.md`.

## Body limit

The seen route sets a body limit of 1 KiB (S06). The body holds one number. The read route has no body. The global limit of the app applies to it.

## Rate limit

No S9 route skips the global limiter (S15). One poll every 60 seconds and the panel actions stay far below 100 requests in 15 seconds (AB7).

## Activity log

The seen and read handlers write no activity log. They change only the read state of the person's own rows, at each panel open and each click. The plan adds both handler names to the exempt list of rule R002 (`apps/api/scripts/conventions/r002-log-activity.ts`), each with its reason. The ticket actions that write a notification keep their own activity log row.

## Contract changes

| Date | Change | Breaking (H06) | Plan |
|---|---|---|---|
| 2026-12-16 | Add 3 endpoints: list, seen, read. Add the shared schemas of their requests and answers, and the enums `NOTIFICATION_TYPE` and `NOTIFICATION_AUDIENCE` | no (additive) | planned (2026-12-16-ticket-notification.md) |
| 2026-12-16 | No existing schema of S1, S2, S3, or S5 changes. The ticket services gain an internal call; their answers stay the same | no | planned (2026-12-16-ticket-notification.md) |
