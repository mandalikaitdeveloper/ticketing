# Soft Delete — Trash, Restore, Clean Trash, Suspend (D11)

Soft delete is not the default. Use it only when users must restore data, or when history still
references the row (for example a `distribution-center` that a `replenishment-plan` references). Posted records are never deleted; they change
status or get a reversal (S13). Everything else uses hard delete with the activity log as history.
Accounts use status (suspend) instead of `deleted_at`.

## Lifecycle

```
active (deleted_at IS NULL)
  │  DELETE /:slug  → updateMany({ where: { slug, deleted_at: null }, data: { deleted_at: new Date() } })
  ▼
trashed (deleted_at IS NOT NULL)   ← POST /:slug/restore sets deleted_at = null
  │  DELETE /trash/clean → deleteMany({ where: { deleted_at: { not: null } } })   (manual, permissioned)
  │  retention job: deleted_at older than 90 days and no FK reference → <table>_archive
  ▼
archived (<table>_archive)         ← no restore endpoint; the row left the live table
  │  retention job: archived_at older than 365 days → hard delete
  ▼
gone
```

Clean trash is a user action with the module's delete permission and an activity log entry
(`CLEAN`). The retention job (§6) is required for a NEW soft-delete table (D11, user decision
2026-10-20).

**Gap.** No Ticketing table uses `deleted_at` yet, so no table has a `<table>_archive` table or a
retention job (`apps/api/prisma/schema.prisma`). Every NEW soft-delete table adds both. The examples
below use `distribution-center`, an example name: Ticketing has no such module yet.

## 1. Schema

```prisma
model DistributionCenter {
  // ...
  slug       String    @unique
  deleted_at DateTime?
  updated_by String?

  @@index([deleted_at])
  @@index([deleted_at, updated_at])     // the default list order
  @@index([deleted_at, name])           // the name sort
  @@index([region, name], where: raw("deleted_at IS NULL"), map: "distribution_centers_active_region_name_idx")
  @@map("distribution_centers")
}
```

Checklist:
- [ ] `deleted_at DateTime?`.
- [ ] NEW table: a partial index on active rows for each list query, for example
      `@@index([updated_at], where: raw("deleted_at IS NULL"), map: "<table>_active_updated_at_idx")`.
      The `partialIndexes` preview feature is on (`schema.prisma:4`). The `deleted_at`-leading
      indexes above are the older shape in existing tables.
- [ ] NEW table: a `<table>_archive` model and a retention job (§6).
- [ ] A unique column that must be reusable after delete uses a partial unique index
      (`@@unique([field], where: raw("deleted_at IS NULL"), map: "...")`). Otherwise the create
      and restore paths map P2002 to a business error.
- [ ] `onDelete: Restrict` on relations from history tables, so clean trash cannot delete a
      referenced row (map P2003 to 409).

## 2. Service reads

Every normal read filters `deleted_at: null`. The trash list reads `deleted_at: { not: null }`:

```ts
deleted_at: query.trash ? { not: null } : null,
```

A detail lookup treats a trashed row as missing: `if (!row || row.deleted_at !== null) throw new NotFoundError(…)`.
Workers that must see trashed rows (a sync worker delete branch) read without the filter and say so in a comment.

## 3. Soft delete and restore

```ts
export const softDelete = async (slug: string, actorEmail: string): Promise<{ deleted: boolean }> => {
    const existing = await prisma.distributionCenter.findUnique({ where: { slug } });
    if (!existing) throw new NotFoundError("Pusat Distribusi tidak ditemukan");
    if (existing.deleted_at !== null) throw new BadRequestError("Pusat Distribusi sudah ada di trash");

    // conditional write: a parallel delete cannot run twice (D12)
    const result = await prisma.distributionCenter.updateMany({
        where: { slug, deleted_at: null },
        data: { deleted_at: new Date(), updated_by: actorEmail },
    });
    if (result.count === 0) throw new BadRequestError("Pusat Distribusi sudah ada di trash");
    return { deleted: true };
};
```

Restore is the mirror: `where: { slug, deleted_at: { not: null } }`, `data: { deleted_at: null }`.
Map P2002 on restore when another active row now owns a unique value.

Routes (register static paths before `/:slug`):

| Route | Permission | Activity |
|---|---|---|
| `DELETE /:slug` | `<module>:delete` | `DELETE` |
| `POST /:slug/restore` | `<module>:restore` (or `:delete` when the module has no restore key) | `UPDATE` |
| `DELETE /trash/clean` | `<module>:delete` | `CLEAN` |
| `GET /?trash=true` | `<module>:read` | — |

## 4. Status instead of `deleted_at`

Ticketing has no account table: ERP owns the person (ADR 0007). A row that needs a lifecycle uses a
status column or an `ended_at` timestamp, as `SsoSession` does (`ended_at`, `end_reason`).
- An end is a conditional update that is re-checked in the write (`updateMany` with a `where`
  guard, `count === 0` → 404 or no-op), so two parallel ends cannot both win.
- A hard delete runs only from a terminal state, re-checked in the write (TOCTOU guard).

## 5. Tests

- A trashed row is absent from the list and the detail (404), and present in `?trash=true`.
- Delete twice → 400 the second time; restore of an active row → 400.
- Two parallel deletes → one success (T07).
- Clean trash removes only trashed rows; a referenced row returns 409 and stays.
- A unique value of a trashed row: reusable (partial unique) or a clear 400 (full unique), as the module decided.
- NEW table, retention job (§6): an unreferenced row trashed 91 days ago moves to `<table>_archive`;
  a referenced row and a row trashed 89 days ago stay; an archive row 366 days old is deleted.
  Pass `now` into the service function, so the test needs no clock fake.
- NEW table, FK list: a test reads the inbound FKs from `pg_constraint`
  (`contype = 'f' AND confrelid = '<table>'::regclass`) and compares them with the job's
  `NOT EXISTS` list. A new FK then fails the test until the job checks it.

## 6. Retention job (NEW soft-delete tables)

Required for every NEW soft-delete table (D11, user decision 2026-10-20). Existing tables are
backlog (Lifecycle → Gap). Two limits:

| Step | Rows | Action |
|---|---|---|
| Archive | `deleted_at` older than **90 days**, and no FK reference | Move to `<table>_archive` in one transaction |
| Purge | `<table>_archive.archived_at` older than **365 days** | Hard delete |

**Archive table.** Declare it in `schema.prisma`, so `migrate dev` does not propose a drop:

```prisma
model DistributionCenterArchive {
  id          Int      @id                 // the live id; no autoincrement
  slug        String                       // no @unique: a new active row can reuse the slug
  // ... every other live column, same types ...
  deleted_at  DateTime
  archived_at DateTime @default(now())

  @@index([archived_at])
  @@map("distribution_centers_archive")
}
```

The archive has no relations, no FKs, and no business unique constraints. It holds the row for
audit only. No endpoint restores or lists it unless the module docs decide one.

**Archive step.** One statement in one transaction, one bounded batch per call:

```ts
// <feature>.service.ts — worked example on distribution centers (an example name, no such table yet)
const RETENTION_BATCH = 500;
const DAY_MS = 24 * 60 * 60 * 1000;

export async function archiveTrashedDistributionCenters(now: Date): Promise<number> {
    const cutoff = new Date(now.getTime() - 90 * DAY_MS);
    return prisma.$transaction((tx) => tx.$executeRaw`
        WITH picked AS (
            SELECT dc.id FROM distribution_centers dc
            WHERE dc.deleted_at < ${cutoff}
              AND NOT EXISTS (SELECT 1 FROM replenishment_plans rp WHERE rp.distribution_center_id = dc.id)
              AND NOT EXISTS (SELECT 1 FROM stock_positions sp WHERE sp.distribution_center_id = dc.id)
            ORDER BY dc.deleted_at, dc.id
            LIMIT ${RETENTION_BATCH}
            FOR UPDATE SKIP LOCKED
        ), moved AS (
            DELETE FROM distribution_centers dc USING picked
            WHERE dc.id = picked.id AND dc.deleted_at < ${cutoff}
            RETURNING dc.*
        )
        INSERT INTO distribution_centers_archive (id, slug, /* every column */ deleted_at, archived_at)
        SELECT id, slug, /* every column */ deleted_at, now() FROM moved`,
        { maxWait: 10_000, timeout: 60_000 });
}

export async function purgeDistributionCenterArchive(now: Date): Promise<number> {
    const cutoff = new Date(now.getTime() - 365 * DAY_MS);
    return prisma.$executeRaw`
        DELETE FROM distribution_centers_archive WHERE id IN (
            SELECT id FROM distribution_centers_archive WHERE archived_at < ${cutoff}
            ORDER BY archived_at LIMIT ${RETENTION_BATCH})`;
}
```

Rules:
- Add one `NOT EXISTS` for **every** inbound FK, including `Cascade` and `SetNull` ones. The
  example inbound FKs to `distribution_centers` are `replenishment_plans.distribution_center_id` and
  `stock_positions.distribution_center_id` (both `Restrict`).
- A `Restrict` FK is the backstop: a race fails the batch, the transaction rolls back, and the
  next run retries. A `Cascade` FK has no backstop, so a reference to a soft-delete table uses
  `onDelete: Restrict` (§1).
- Re-check `deleted_at < cutoff` in the `DELETE`, so a row restored during the run stays.
- Write the column list in full. `SELECT *` breaks when a migration adds a column.
- The job and its schedule: `backend-jobs` → `references/schedules.md` → Retention job.
