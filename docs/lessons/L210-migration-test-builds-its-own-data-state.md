# L210 — A migration test of a data move builds its own start state

Date: 2026-12-18 · Area: database · Source: verification · Status: active
Keywords: migration test, data migration, resetDatabase, test order, categories, seed, rollback, test:migration

## Symptom

`bun run test:migration` failed for the category move of ticket BR42: the stored list showed the S1 seed, not the moved list. The new file passed alone only on a database that no other file had touched.

## Cause

`ticket-notification.migration.test.ts` calls `resetDatabase()`, which commits the S1 category fixture. `bun test` runs the files in name order, so a later file sees the fixture, not the migrated rows. A test that reads the stored rows of a seed or a data move depends on the order of the files.

## Rule

In a migration test of seed or moved data, rebuild the start state inside a rolled-back transaction, then run the migration file there.

## Guard

`apps/api/src/test/migration/ticket-software-types.migration.test.ts` (`restoreOldList()` before each run of the move file). The S1 seed case (AC26 of `directory-tables.migration.test.ts`) now reads the seed statement of its migration file.

## Evidence

`docs/plans/2026-12-18-ticket-software-types.md` → Ledger, T2 rows.
