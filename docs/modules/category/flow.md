# Category — Flows

Rules: [README](README.md). Data: [data.md](data.md). Endpoints: [api.md](api.md). Screens: [ui.md](ui.md).

S8 adds four writes and one read on the S1 table `categories`. It adds no queue, no job, and no call to another feature's service.

## Status lifecycle

```mermaid
stateDiagram-v2
    [*] --> active: add (IT Admin), S1 seed
    active --> inactive: deactivate (IT Admin), unless it is the last active
    inactive --> active: activate (IT Admin)
    active --> active: rename, reorder; activate again (no-op)
    inactive --> inactive: rename, reorder; deactivate again (no-op)
```

| Action | From | To | Who | Guard | Side effects | Status |
|---|---|---|---|---|---|---|
| add | – | active | `ticketing:category:manage` | fewer than 100 rows (BR8); a free name (BR3) | one row; activity log `CREATE` | planned |
| rename, reorder | active or inactive | same | `ticketing:category:manage` | a free name (BR3); order 1 to 999 | activity log `UPDATE` when a value changed | planned |
| deactivate | active | inactive | `ticketing:category:manage` | another active row exists (BR6) | activity log `UPDATE` | planned |
| activate | inactive | active | `ticketing:category:manage` | none | activity log `UPDATE` | planned |

No category is deleted (BR10).

## Access gate and scope

The IT Admin gate of [`../holiday/flow.md`](../holiday/flow.md) → Access gate and scope, unchanged. One list for the deployment (S09).

## Set lock

Two writes can break a rule over the set: add (BR8, at most 100) and deactivate (BR6, at least one active). Each runs in one `prisma.$transaction` that starts with `pg_advisory_xact_lock(<categories set key>)` through `tx.$queryRaw` (D14). The key is one named constant of the category service. The lock ends with the transaction.

| Write | Inside the lock, in this order |
|---|---|
| add | 1. count all rows; 100 or more → 409 `CATEGORY_LIMIT_REACHED`. 2. without `sort_order`, read the highest number and add 1; when the highest is 999, use 999 (equal numbers are allowed, BR4). 3. insert. P2002 on the name index → 409 `CATEGORY_NAME_TAKEN` |
| deactivate | 1. read the row by id; none → 404. 2. already inactive → answer the row, no write (A2). 3. count the active rows; 1 → 409 `CATEGORY_LAST_ACTIVE`. 4. update `is_active = false` |

Two adds at 99 rows, or two deactivations of the last two active rows, run one after the other. The second sees the first one's commit and gets 409 (AC14, AC17). Rename, reorder, and activate take no lock: the name index guards the name, and an activate can break no set rule.

## Rename and reorder

| Step | Detail |
|---|---|
| 1 | One `update` by id with the sent fields. P2025 → 404 `CATEGORY_NOT_FOUND`; P2002 on the name index → 409 `CATEGORY_NAME_TAKEN` (`src/lib/prisma-errors.ts`) |
| 2 | Values equal to the stored ones after trim → 200 with the item, no write, no activity log (S5 "No-op change") |
| 3 | Activity log `UPDATE` after the write, with the old and the new values |

A rename to the same name in other case ("Aplikasi" → "aplikasi") is a change of the same row; the unique index allows it (AC9).

## Activate

One `update` by id with `is_active = true`. P2025 → 404. An active row answers 200 with no write (A2).

## Effect on the form options

The S2 options read (`GET /api/app/tickets/categories`) filters `is_active = true` and orders by `sort_order`, then `name` (S2 api.md). It reads at each call. So a write of S8 shows on the next read of the create form, the edit form, and the change type dialog with no code change there (AC11, AC15, AC21). S2 and S5 keep their 422 for an inactive category that is not the current one (AC12).

## Web flow

| Step | Detail |
|---|---|
| List | One query, no params. The tabs split `items` by `is_active` on the client. The URL keeps `status` |
| Writes | Each success invalidates the category settings query and the S2 options query (the form options change) |
| 409 | `CATEGORY_NAME_TAKEN` → the field `name`. `CATEGORY_LIMIT_REACHED` and `CATEGORY_LAST_ACTIVE` → a toast (ui.md → Forms) |

## Jobs and cross-module calls

| Call | Where | Detail | Status |
|---|---|---|---|
| Advisory lock | category service | `pg_advisory_xact_lock` with one named key, inside the transaction (D14) | planned |
| Activity log | controller | `logActivity` after each write (R002) | planned |
| S2 options read | ticket module | unchanged; reads the same table | planned |

No BullMQ job.
