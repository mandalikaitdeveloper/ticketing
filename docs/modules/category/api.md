# Category — API

After the contract lock, the source of truth is `@ticketing/shared` (`packages/shared/src/category/`) and the route file in `apps/api/src/modules/application/category/`. This file lists endpoints, permissions, and error cases. It does not copy Zod fields. Error envelope and codes: `apps/api/docs/ERROR_HANDLING.md`. Rules: [README](README.md). Screens: [ui.md](ui.md). Data: [data.md](data.md). Flows: [flow.md](flow.md).

Base path: `/api/app/categories`. Boundary names are `snake_case`. A category is named by its `id` in every path. Categories have no business code, and the name changes (BR5), so the name cannot be the key (L048 needs a stable code; the `id` is the stable one).

## Gate

Every endpoint of this file runs the gate: `authenticate`, `requirePerm(category:manage)`, `bodyLimit` (routes with a body), `validate(...)`, then the service. History: the gate was `requirePerm(ticketing:role:it-admin)` plus a role check; replaced by `category:manage` (rbac, 2026-12-17). The S2 options read `GET /api/app/tickets/categories` uses `category:read`, held by all three presets (rbac BR13).

## Endpoints

| Method | Path | Purpose (consumer) | Gate | Success | Errors | ACs | Status |
|---|---|---|---|---|---|---|---|
| GET | `/api/app/categories` | Every category, active and inactive, in form order (ui.md → category list: Tabs, Table toolbar, rows, Tambah Kategori visibility) | IT Admin gate | 200 | 401, 403 | AC1, AC2, AC18 | planned |
| POST | `/api/app/categories` | Add a category (ui.md → add dialog: Tambah). Writes the activity log `CREATE` | IT Admin gate | 201 | 401, 403, 409, 413, 422 | AC2 to AC7, AC17, AC20 | planned |
| PATCH | `/api/app/categories/:id` | Rename and change the order number (ui.md → edit dialog: Simpan). Writes the activity log `UPDATE` when a value changed | IT Admin gate | 200 | 401, 403, 404, 409, 413, 422 | AC2, AC5, AC7 to AC10, AC20 | planned |
| POST | `/api/app/categories/:id/deactivate` | Deactivate (ui.md → row: Nonaktifkan). Writes the activity log `UPDATE` when the flag changed | IT Admin gate | 200 | 401, 403, 404, 409, 422 | AC2, AC11, AC13, AC14, AC16, AC20 | planned |
| POST | `/api/app/categories/:id/activate` | Reactivate (ui.md → row: Aktifkan). Writes the activity log `UPDATE` when the flag changed | IT Admin gate | 200 | 401, 403, 404, 422 | AC2, AC15, AC16, AC20 | planned |

Not in S8: any delete route (BR10). A `DELETE /api/app/categories/:id` answers 404 from the router (AC19).

Why two action endpoints and not `is_active` in the PATCH: deactivate has its own invariant (one active stays, BR6) and its own lock. The PATCH writes only free values (name, order). An action endpoint keeps each invariant on one path (D12, D14). The pattern follows the S5 actions.

## Request and answer shapes (names only)

| Endpoint | Request | Answer |
|---|---|---|
| `GET /categories` | none | `items` of `id`, `name`, `sort_order`, `is_active`, at most 100, ordered by `sort_order`, then `name`; `limit` (100) |
| `POST /categories` | `name`, optional `sort_order` | the item (`id`, `name`, `sort_order`, `is_active`) |
| `PATCH /categories/:id` | param `id`; body optional `name`, optional `sort_order`, at least one | the item |
| `POST /categories/:id/deactivate` | param `id`; no body | the item |
| `POST /categories/:id/activate` | param `id`; no body | the item |

- Every request schema is strict. An unknown key gives 422 (AB2). `is_active` in a PATCH body is an unknown key.
- `name` is 1 to 100 characters after trim (BR3). The name order of BR4 is the database order of `name` (`ORDER BY sort_order, name`), as in the S2 options read.
- `sort_order` is a whole number from 1 to 999 (BR4, A1). Without it, the service sets the highest current number plus 1. When the highest number is 999, the new category gets 999 too: equal numbers are allowed, and the name orders them (BR4).
- `limit` lets the web hide "Tambah Kategori" at 100 without a copy of the number (FA01).
- The param `id` is a UUID (`z.guid()` as the S2 `category_id`). A malformed id gives 422, an unknown id gives 404 (AB6).
- A deactivate of an inactive category, and an activate of an active one, answer 200 with the item and write nothing (A2, AC16).
- Every answer is a DTO mapped from rows (H04). It never names `created_at` or `updated_at`.

## Error codes

| Status | Code | When | Status |
|---|---|---|---|
| 401 | `UNAUTHORIZED` | no session | planned |
| 403 | `FORBIDDEN` | wrong role or key (BR1) | planned |
| 404 | `CATEGORY_NOT_FOUND` | no category with this id | planned |
| 409 | `CATEGORY_NAME_TAKEN` | the name equals another category's name without regard to case. `details.field` is `name` (BR3, AC6, AC9) | planned |
| 409 | `CATEGORY_LIMIT_REACHED` | an add when 100 categories exist (BR8, AC17) | planned |
| 409 | `CATEGORY_LAST_ACTIVE` | a deactivate of the last active category (BR6, AC13, AC14) | planned |
| 413 | `PAYLOAD_TOO_LARGE` | a body over 32 KiB on POST or PATCH (S06) | planned |
| 422 | `VALIDATION_ERROR` | a field fails the schema (a control character in `name`, L202), an unknown key, an empty PATCH, a malformed id | planned |
| 429 | `TOO_MANY_REQUESTS` | the global limiter | implemented |

## Rate limit

No category route skips the global limiter (S15). The settings read costs at most 100 rows.

## Contract changes

| Date | Change | Breaking (H06) | Plan |
|---|---|---|---|
| 2026-12-16 | Add 5 endpoints under `/api/app/categories`, their schemas in `packages/shared/src/category/`, and the four error codes | no (additive) | planned (`docs/plans/2026-12-16-ticket-holiday-category.md`) |
| 2026-12-16 | The S2 options read keeps its path, gate, and shape. Its rows now change at run time (active flag, order, name) | no | planned (`docs/plans/2026-12-16-ticket-holiday-category.md`) |
