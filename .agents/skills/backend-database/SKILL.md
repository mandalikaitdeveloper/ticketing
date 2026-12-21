---
name: backend-database
description: All database work in the backend — create or change Prisma models, relations, enums, indexes (composite, partial, GIN trigram), and constraints in apps/api/prisma/schema.prisma; write Prisma 7 migrations (migrate dev, --create-only for CHECK constraints and backfills, migrate deploy); choose a delete strategy (never, hard, soft delete with trash, suspend); write ORM and raw SQL queries ($queryRaw, Prisma.sql, Prisma.join, unnest, ON CONFLICT); transactions, row locks, and advisory locks; fix Prisma client, migration drift, and test-database errors; tune slow queries. Use whenever a task touches the schema, migrations, a service query, SQL, Postgres, or Prisma — "add a column", "bikin tabel", "tambah index", "query lambat", "soft delete", "migration error", "prisma generate", "P2002".
---

# Database — Prisma Models, Migrations, Queries, Transactions

Stack: PostgreSQL + Prisma 7 with `@prisma/adapter-pg` on a `pg` Pool. The schema is
`apps/api/prisma/schema.prisma`; migrations live in `apps/api/prisma/migrations/`; the CLI
config is `apps/api/prisma.config.ts`. All are committed. Only `*.service.ts` files (and
`src/lib/` primitives, workers, bulk upserts) import `config/prisma` (arch D1).

Rules: D01–D14 (`../backend-dev-flow/references/rules/data.md`). Read only the reference you need:

| Reference | Read when |
|---|---|
| `references/queries.md` | Writing ORM queries, raw SQL, enums, dynamic filters, bulk upserts, locks |
| `references/soft-delete.md` | A table uses soft delete (trash, restore, clean trash) or suspend |
| `references/offline-troubleshooting.md` | Prisma client, migration, drift, or test-database errors; CI fails on Prisma |
| `references/performance.md` | Slow query, index design, `EXPLAIN` |
| `references/schema-design.md` | A new model or a big schema change: normalization check, column rules, hot path, privileges, a reference schema |

## Local setup

```bash
pg_isready                                         # host Postgres; no Docker (AGENTS.md → Local setup)
cd apps/api                                         # run Prisma only from here; elsewhere bunx fetches another version (L183)
bunx prisma migrate deploy && bunx prisma generate # development database from apps/api/.env
bun run test:setup                                 # migrate ticketing_test
```

Run Prisma commands from `apps/api`. `prisma.config.ts` loads `DATABASE_URL` from
`apps/api/.env` through `dotenv/config`. It never reads `.env.test`: for the test database, pass
`DATABASE_URL` explicitly and check that its name contains `_test` before any write
(`docs/conventions/testing-policy.md`).

## Migration workflow (D01)

```bash
cd apps/api
# 1. edit prisma/schema.prisma
bunx prisma migrate dev --create-only --name add_distribution_center_region_index   # write only, never apply first
# 2. read prisma/migrations/<timestamp>_add_distribution_center_region_index/migration.sql:
#    delete every unintended DROP (see the MUST below); add SQL the schema cannot express
#    (CHECK, backfill, special index) in the same file
# 3. apply it
bunx prisma migrate dev
bunx prisma migrate status                                           # nothing pending, no drift
```

Before a migration reuses a data statement of an older migration, read that table in the current `schema.prisma` (L096).
A later migration can move a column to another table, and the old statement then fails halfway.

**MUST: read every generated `migration.sql` before you apply or commit it (L014).** Delete every
`DROP INDEX`, `DROP CONSTRAINT`, or other drop that your change did not intend. Prefer
`--create-only`, so you can read the file before it runs. Known drift: none now. The Ticketing baseline
migration holds no raw-SQL index that `schema.prisma` lacks. A raw index that `schema.prisma` does not
declare makes every `migrate dev` propose to drop it. Delete that `DROP INDEX` line by hand. Declare a new raw
index in `schema.prisma` when Prisma can express it (a partial unique with `where: raw(...)`, a GIN trigram
with `ops: raw("gin_trgm_ops")`). Use raw SQL only when it cannot (CHECK, expression index).

Then from the repo root: `bun .agents/skills/backend-verify/scripts/backend-verify.ts --only prisma,migrate`
(validate, generate, and `migrate status` against the development and test databases).

Every new model:

1. Write the **delete strategy** (never / hard / soft / status) in the module's
   `docs/modules/<module>/data.md`. A NEW soft-delete model adds `deleted_at DateTime?`, a
   partial index on active rows, a `<table>_archive` model, and a retention job (D11,
   `references/soft-delete.md` §6).
2. Id: `String @id @default(uuid())` (newer tables) or `Int @id @default(autoincrement())`
   (follow the neighbors); a public `slug String @unique` when users or URLs address the record.
3. `created_at DateTime @default(now())`, `updated_at DateTime @updatedAt`; `updated_by String?`
   for master data (the actor's email, S10).
4. Money, rates, and fractional quantities `Decimal @db.Decimal(p, s)` (whole-unit counts, such as SKU piece counts, are `Int`); status as a Prisma `enum` with the
   same values in `packages/shared/src/enums.ts` (D07, G12, D06).
5. Relations with `onDelete: Restrict` for history and posted records; an `@@index` on every FK column (D02).
6. Indexes for the list query and every filter and sort column; a GIN trigram index for `contains`
   search; a partial index for "active rows" or "one open X per Y" (D02, D13).
7. `@@map("snake_case_plural")`, `snake_case` fields.
8. Normalization check done and written in the module `data.md` (`references/schema-design.md` §1).

Never edit a migration that ran anywhere outside your machine. Add a new one.

### Changing a model that already has data

- Add a required column in steps: add it as optional → backfill in a `--create-only` migration →
  make it required in the next migration.
- Rename: add the new column → write both → switch reads → drop the old column, across releases.
- A new enum value: add it in its own migration and update `@ticketing/shared/enums` in the same change
  (parity). Removing a value needs a data migration first.
- Large tables: build an index with `CREATE INDEX CONCURRENTLY` in its own `--create-only`
  migration; Prisma runs each migration in a transaction, so check the migration notes before you
  rely on `CONCURRENTLY`.
- Data migrations with a contract get a test in `src/test/migration/` (`bun run test:migration`,
  disposable `_test` database, CI job `backend-migration`).
- Run that test on the real migrated tables (one transaction, rolled back), never on a table the
  test creates itself: a fake table hides a wrong column (L021).
- When a soft delete cascades to a child, grep every writer that clears the parent `deleted_at`, not only restore (L112).
- In a seed or data migration test, rebuild the start state in a rolled-back transaction, then run the migration (L210).
- In a migration test of a RESTRICT foreign key, accept 23001 and 23503, and assert the constraint name (L214).

## Transactions and locks (D03, D12–D14)

```ts
// Example only: Ticketing has no replenishment-plan module yet.
const result = await prisma.$transaction(async (tx) => {
    const [locked] = await tx.$queryRaw<Array<{ id: string; version: number }>>`
        SELECT id, version FROM replenishment_plans WHERE slug = ${slug} FOR UPDATE`;
    if (!locked) throw planNotFound();
    if (locked.version !== input.expected_version) throw staleVersion();
    const created = await tx.replenishmentPlanLine.create({ data: { /* ... */ } });
    await tx.replenishmentPlan.update({ where: { id: locked.id }, data: { version: { increment: 1 } } });
    return created;
}, { maxWait: 10_000, timeout: 30_000 });
```

- Every call in the callback uses `tx`. A throw rolls back everything.
- Lock rows you decide on (`FOR UPDATE`), or take a transaction-scoped advisory lock first
  (`pg_advisory_xact_lock`, `references/queries.md` → Row locks). Follow the documented lock order (`references/queries.md` → Row locks).
- Before you add a lock, grep every writer of the table, workers included, and fit all into one order (L061).
- Counters and stock-position quantities: `{ increment }`/`{ decrement }` with a `where` guard and a
  `count` check (D08). No shared stock posting function exists in Ticketing yet.
- No S3, Google, HTTP, or BullMQ calls inside the callback.
- Bulk work: chunks of 500 rows, one transaction per chunk, explicit `{ maxWait, timeout }`.

## Done checklist

- [ ] Add each new RESTRICT child table to `src/test/setup.ts` cleanup before its parent (L144).

- [ ] Migration created with `prisma migrate dev`; one logical change; no edit of an applied migration (D01).
- [ ] Every generated `migration.sql` read; no unintended `DROP INDEX` or `DROP CONSTRAINT` (for example a raw-SQL partial or trigram index that `schema.prisma` does not declare) (D01).
- [ ] `prisma validate` and `prisma generate` ran; `migrate status` shows nothing pending on the development and test databases (D06).
- [ ] Delete strategy written in `data.md`; soft delete has `deleted_at` indexes, restore, and clean trash (D11).
- [ ] NEW soft-delete table: partial index `WHERE deleted_at IS NULL` per list query, `<table>_archive`, and a retention job (archive after 90 days unless an FK references the row; purge the archive after 365 days) (D11).
- [ ] Normalization check done: BCNF or 3NF, each denormalization has a reason (`references/schema-design.md`).
- [ ] Every FK and filter or sort column indexed; GIN trigram for `contains` search (D02).
- [ ] Invariants backed by `@unique`, partial unique, or a named `CHECK` (D13).
- [ ] Raw SQL only as tagged templates; sort columns from an enum (D04, D05).
- [ ] No query inside a loop (D09).
- [ ] New Prisma enum values equal `@ticketing/shared/enums` (`bun scripts/check-parity.ts --strict`).
- [ ] `prisma migrate reset` or a destructive command ran only after the user agreed, and only on a development or `_test` database.
- [ ] `prisma`, `@prisma/client`, and `@prisma/adapter-pg` pinned to one exact version; an upgrade changes them alone (L066).
