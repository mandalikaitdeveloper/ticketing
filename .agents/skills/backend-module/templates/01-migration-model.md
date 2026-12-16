# Template 01 — Prisma Model and Migration

Example: `DistributionCenter`, master data with **soft delete** (D11) and a slug identity. This
is an illustrative example: no such model exists in Ticketing yet. For a hard-delete
model, drop `deleted_at`, its indexes, and the restore and clean-trash endpoints. For a
never-delete model (approved documents such as a replenishment plan), also drop the delete endpoint
and use a status column, a `version` column, and a reversal relation instead (S13, D12).

## `apps/api/prisma/schema.prisma`

```prisma
enum DistributionCenterStatus {
  ACTIVE
  INACTIVE
}

model DistributionCenter {
  id         Int                      @id @default(autoincrement())
  code       String                   @unique @db.VarChar(15)     // business code, user-visible
  name       String                   @db.VarChar(100)
  slug       String                   @unique                     // public identity; set once at create
  region     String?                  @db.VarChar(100)
  status     DistributionCenterStatus @default(ACTIVE)
  updated_by String?                                              // actor email (S10)
  deleted_at DateTime?                                            // soft delete (D11)
  created_at DateTime                 @default(now())
  updated_at DateTime                 @updatedAt

  // Example relation: StockPosition is a future model, not part of Ticketing yet.
  stock_positions StockPosition[]

  // One index per list filter and sort key (D02); soft-delete lists lead with deleted_at.
  @@index([name])
  @@index([updated_at])
  @@index([deleted_at])
  @@index([deleted_at, updated_at])
  @@index([deleted_at, name])
  @@index([status, deleted_at, updated_at])
  @@index([region, name], where: raw("status = 'ACTIVE' AND deleted_at IS NULL"), map: "distribution_centers_active_region_name_idx")
  @@map("distribution_centers")
}
```

Rules:
- Every enum used on the wire gets the same values in `packages/shared/src/enums.ts` (D06):
  `export const DistributionCenterStatus = ["ACTIVE", "INACTIVE"] as const;`.
- Money, rates, and quantities: `Decimal @db.Decimal(p, s)` (D07).
- A child model indexes its FK: `distribution_center_id Int` + `@@index([distribution_center_id])`, and uses
  `onDelete: Restrict` when history depends on the parent.
- Name every partial and GIN index with `map:`.
- `DistributionCenter` shows the older index shape and has no retention job (D11 backlog). A NEW soft-delete
  model uses a partial index `where: raw("deleted_at IS NULL")` per list query and adds a
  `<Model>Archive` model and a retention job (`backend-database` → `references/soft-delete.md` §6).

## Migration

```bash
cd apps/api
bunx prisma migrate dev --name create_distribution_centers
```

Prisma writes `prisma/migrations/<timestamp>_create_distribution_centers/migration.sql`. Read it before you
commit: check that it creates exactly what you intended and drops nothing. Prisma cannot
express some indexes (hand-written partial or GIN indexes). When `migrate dev` proposes a
`DROP INDEX` for an index you did not touch, delete that line (`backend-database` → Migration
workflow).

Constraints the schema language cannot express go in a `--create-only` migration:

```bash
bunx prisma migrate dev --create-only --name add_distribution_center_checks
```

```sql
-- prisma/migrations/<timestamp>_add_distribution_center_checks/migration.sql
ALTER TABLE "distribution_centers" ADD CONSTRAINT "distribution_centers_code_format_check" CHECK ("code" ~ '^[A-Z0-9-]+$');
```

```bash
bunx prisma migrate dev          # applies it
bunx prisma generate             # if migrate dev did not already
```

The `CHECK` constraints repeat the zod validation on purpose. The database is the last line of
defense for data written by imports, workers, and future code paths (D13).

## Delete strategy note

Write the strategy in `docs/modules/<module>/data.md`:
`DistributionCenter — soft delete (trash, restore, clean trash with ticketing:distribution-center:write)`.
