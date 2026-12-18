# Category — Data

Source of truth after migration: `apps/api/prisma/schema.prisma` and `apps/api/prisma/migrations/`. Global ERD: `apps/api/docs/DATABASE.md`. Rules: [README](README.md). Flows: [flow.md](flow.md). Endpoints: [api.md](api.md). Base model: `docs/modules/department/data.md` (slice S1).

S8 adds no model. It changes `Category` (S1) with one CHECK and one default. The change goes in the S8 migration `ticket_holiday_category` with the `Holiday` model ([`../holiday/data.md`](../holiday/data.md)).

## Model

```mermaid
erDiagram
    CATEGORY ||--o{ TICKET : "classifies (category_id, Restrict)"
    CATEGORY {
        string id PK
        string name "unique lower(name), not blank"
        int sort_order "1 to 999 (new CHECK), default 1 (was 0)"
        boolean is_active
    }
```

## Models

| Prisma model (table) | Change | Key constraints | Indexes | Status |
|---|---|---|---|---|
| `Category` (`categories`) | `sort_order` gets the CHECK `categories_sort_order_range`: `sort_order BETWEEN 1 AND 999` (BR4, D13). Its default changes from 0 to 1, so an insert that omits it passes the CHECK. No new column | S1: PK `id`; CHECK `categories_name_not_blank`; unique index `categories_name_lower_key` on `lower(name)`. S8: the CHECK above | S1 unchanged | planned |

The S1 seed has `sort_order` 1 to 5 (`migration.sql:72-78`), so the CHECK holds for every existing row. No release and no other data exist before S7. The migration adds the CHECK with no backfill.

## Enums

None.

## Normalization

Unchanged from S1 (`docs/modules/department/data.md` → Normalization): BCNF, determinants `id` and `lower(name)`.

- The ticket count per category is not stored and not shown (Non-goals).
- The count of categories (BR8) and the count of active categories (BR6) are read under the lock of each write (flow.md). A stored counter would need the same lock.

## Reference check

| Reference element | Decision | Reason |
|---|---|---|
| FRM-IT-03 §XIII `categories` (`id`, `name` unique, `is_active`) | kept (S1) | S8 adds the writers |
| S1 `sort_order` default 0 | changed to 1 | The CHECK of BR4 refuses 0. Every writer of S8 sets the value. A test fixture that omits it gets 1 |
| A `deleted_at` column | not taken | BR10: never deleted. `is_active` is the status (D11) |

L137 check: `scripts/`, `apps/api/prisma/`, `packages/shared/scripts/`, and the test code hold no writer of `categories.sort_order` other than the S1 seed (grep run 2026-12-16 at `7ef1571`). The S2 and S5 plans name no category fixture with a `sort_order`. One writer must change: `resetDatabase()` in `apps/api/src/test/setup.ts` keeps `categories` today (setup.ts:25). S8 tests add, rename, reorder, and deactivate categories, so the reset must delete every row that is not in the seed and restore the five seed rows (names, numbers 1 to 5, active). Tickets go first, because of the FK `Restrict`.

## Delete strategy (D11)

| Model | Strategy | Archive / retention | Reason |
|---|---|---|---|
| `Category` | status (`is_active`), never deleted | Kept for ever | S1 decision. Tickets reference it with `Restrict`. BR6 to BR8, BR10 |

## Data rules

- The name is unique without regard to case among all rows (S1 index). The service maps P2002 on that index to 409 `CATEGORY_NAME_TAKEN` (BR3).
- The order number is 1 to 999 (CHECK). Two rows may share a number (BR4). The order of a read is `sort_order`, then `name`.
- At most 100 rows (BR8) and at least one active row (BR6) are rules over the set. A row CHECK cannot hold them. A transaction-scoped advisory lock serializes the two writes that can break them, and the service counts inside it (flow.md → Set lock, D14). This is the documented exception of D13: the database holds no constraint over the set; the lock and a parallel test are the guard (AC14, AC17).
- A rename does not touch `ticket_changes`: the `reclassified` rows of S5 keep the old name (S5 flow.md → History rows).

## Category move of 2026-12-18

The migration `20261218101400_category_software_list` changes the starting list to ERP, POS, HRIS, DRP, Lainnya. The steps and edge cases are in [ticket data.md](../ticket/data.md#software-request-types-and-categories-arc-2026-12-18). No column, CHECK or index changes. The rules of this folder stay.
