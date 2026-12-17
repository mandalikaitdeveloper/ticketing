# Holiday — API

After the contract lock, the source of truth is `@ticketing/shared` (`packages/shared/src/holiday/`, `packages/shared/src/lib/boundary.ts`) and the route file in `apps/api/src/modules/application/holiday/`. This file lists endpoints, permissions, and error cases. It does not copy Zod fields. Error envelope and codes: `apps/api/docs/ERROR_HANDLING.md`. Rules: [README](README.md). Screens: [ui.md](ui.md). Data: [data.md](data.md). Flows: [flow.md](flow.md). Decision record: `docs/architecture/0017-holiday-calendar-date.md`.

Base path: `/api/app/holidays`. Boundary names are `snake_case`. A holiday date is a calendar date `YYYY-MM-DD` on the wire, never a timestamp (ADR 0017 decision 2). A holiday is named by its date in every path: the date is its business key (FRM-IT-03 §XIII, L048).

## Gate

Every holiday endpoint runs the gate: `authenticate`, `requirePerm(holiday:read)` for the list or `requirePerm(holiday:manage)` for add, rename, and delete, `bodyLimit` (routes with a body), `validate(...)`, then the service. The key check runs before any holiday lookup (AB1). An `is_system` account passes it (neither key is an actor key; BR1). In the table below, "IT Admin gate" means that key guard. History: the gate was `requirePerm(ticketing:role:it-admin)` plus `requireRole`; replaced by `holiday:read` and `holiday:manage` (rbac, 2026-12-17).

## Endpoints

| Method | Path | Purpose (consumer) | Gate | Success | Errors | ACs | Status |
|---|---|---|---|---|---|---|---|
| GET | `/api/app/holidays` | The holidays of one year, the Year options, and the years with no holiday (ui.md → holiday list: Warning, Tahun, Table toolbar, rows) | IT Admin gate | 200 | 401, 403, 422 | AC1, AC2, AC20 to AC22 | planned |
| POST | `/api/app/holidays` | Add one date or a range with one name (ui.md → add dialog: Tambah). Writes the activity log `CREATE` | IT Admin gate | 201 | 401, 403, 409, 413, 422 | AC2 to AC10, AC23 | planned |
| PATCH | `/api/app/holidays/:date` | Rename one holiday (ui.md → rename dialog: Simpan). Writes the activity log `UPDATE` when the name changed | IT Admin gate | 200 | 401, 403, 404, 413, 422 | AC2, AC9, AC12, AC23 | planned |
| DELETE | `/api/app/holidays/:date` | Delete one holiday (ui.md → delete confirm: Hapus). Writes the activity log `DELETE` | IT Admin gate | 200 | 401, 403, 404, 422 | AC2, AC13, AC19, AC23 | planned |
| GET | `/api/app/tickets/:number/target-suggestion` | S5 endpoint. No change of path, gate, or shape. The calculation skips holidays (ui.md → assign dialog) | IT Admin gate (S5) | 200 | as in S5 | AC11, AC14 to AC19 | planned (changed calculation, S5) |

Not in S8: a holiday read for the IT Staff or the Requester (S11 calendar), an import, a yearly repeat, a change of the date of a holiday (BR8), and the working-day count of S10.

## Request and answer shapes (names only)

| Endpoint | Request | Answer |
|---|---|---|
| `GET /holidays` | query `year` (optional) | `year` (the year of the items), `years` (the Year options, ascending), `missing_years` (0 to 2 years that need the warning, ascending), `items` of `date` and `name`, earliest first, at most 366 |
| `POST /holidays` | `start_date`, optional `end_date`, `name` | `items` of `date` and `name`: the holidays that the request added, earliest first |
| `PATCH /holidays/:date` | param `date`; body `name` | `date` and `name` |
| `DELETE /holidays/:date` | param `date` | `date` |

- Every request schema is strict. A key that the schema does not name gives 422 (AB3). A rename that carries `date` in the body gives 422 (AC12).
- `start_date`, `end_date`, the param `date`, and every answer `date` use a new boundary helper `zCalendarDate`: a string `YYYY-MM-DD` that names a real calendar date. A timestamp, a date with a time, or `2027-02-30` gives 422 (AC10, AB6). The output stays a string, not a `Date` (ADR 0017).
- `end_date` is not before `start_date`, and the range holds at most 14 dates. The shared schema checks both, so the web shows the message at the field (BR3, AC5, AC6).
- `name` is 1 to 100 characters after trim (BR5, A1).
- `year` is a whole number (`zQueryNumber`). The service checks that it is one of `years` (422 otherwise, AC20). Without `year`, the answer is the current year.
- The year window of BR6 depends on the date of today. The service checks it, not the shared schema, because only the server clock decides "today" (ADR 0017 decision 5). A date outside the window gives 422 and names the field.
- Every answer is a DTO mapped from rows (H04). It never names `created_at` or `updated_at`.
- The web reads `years` and `missing_years` from the answer. It computes no year rule (FA01).
- No `idempotency_key`. A repeat of an add finds its dates taken and gets 409: the date is the natural key of the guard (S11, AC8).

## Year options and warning

| Item | Decision |
|---|---|
| Today | The calendar date of the server clock in Asia/Jakarta (ADR 0015 decision 4, ADR 0017 decision 5) |
| `years` | The current year minus 1 to the current year plus 2: four years (BR6, A2) |
| `missing_years` | The current year when it has no holiday. The next year when today is 1 October or later and the next year has no holiday (BR13). Both may appear |
| Cost | One grouped read of the holiday count per year for the current and the next year, and one read of the items of `year`. Both bounded |

## Error codes

| Status | Code | When | Status |
|---|---|---|---|
| 401 | `UNAUTHORIZED` | no session | planned |
| 403 | `FORBIDDEN` | wrong role or key (BR1) | planned |
| 404 | `HOLIDAY_NOT_FOUND` | a rename or delete of a date that is not a holiday | planned |
| 409 | `HOLIDAY_DATE_TAKEN` | an add names one or more dates that are holidays already. `details.dates` lists every such date, earliest first (BR4, AC7, AC8) | planned |
| 413 | `PAYLOAD_TOO_LARGE` | a body over 32 KiB on POST or PATCH (S06) | planned |
| 422 | `VALIDATION_ERROR` | a field fails the schema (a control character in `name`, L202), an unknown key, a range over 14 dates, an end before the start, a date or a year outside the window. The detail names the field | planned |
| 429 | `TOO_MANY_REQUESTS` | the global limiter | implemented |

## Rate limit

No holiday route skips the global limiter (S15). An add writes at most 14 rows (AB2).

## Target proposal (S5 endpoint, changed calculation)

| Item | Decision |
|---|---|
| Predicate | The proposal passes a predicate that refuses Saturday, Sunday, and every loaded holiday date to `proposeTarget` (ADR 0015 decision 3, ADR 0017 decision 3) |
| Holiday read | One read of the holiday dates from the date of the request in Asia/Jakarta through 400 days later, before the calculation (flow.md → Target proposal) |
| No working day found | When the guard of ADR 0015 decision 2 stops the search, the answer is `suggested_at: null`. The dialog leaves the field empty, as for a `project` ticket. The service logs a warning (ADR 0017 decision 4) |
| Shape | Unchanged: `priority`, `hours`, `suggested_at` |

## Contract changes

| Date | Change | Breaking (H06) | Plan |
|---|---|---|---|
| 2026-12-16 | Add 4 endpoints under `/api/app/holidays`, their request and answer schemas in `packages/shared/src/holiday/`, the error codes `HOLIDAY_NOT_FOUND` and `HOLIDAY_DATE_TAKEN`, and the boundary helper `zCalendarDate` | no (additive) | planned (`docs/plans/2026-12-16-ticket-holiday-category.md`) |
| 2026-12-16 | `GET /tickets/:number/target-suggestion` (S5) skips holidays. Path, gate, and shape stay. `suggested_at` may now be null for a non-project ticket when no working day exists in the guard | no: the S5 answer already allows null, and the dialog treats null as "no proposal" | planned (`docs/plans/2026-12-16-ticket-holiday-category.md`) |
