-- Category move of ticket BR42 to BR44 (docs/modules/ticket/data.md → Software request types and categories).
-- The starting list becomes ERP, POS, HRIS, DRP, Lainnya. Every match uses lower(name), the key of
-- "categories_name_lower_key", so a name that an IT Admin typed by hand in another case never fails the move.
-- No statement writes ticket_changes: a history row keeps the category name of its time.

-- Step 1: rename "Aplikasi" to "ERP" when no "ERP" row exists. Its tickets show "ERP" through the same row.
UPDATE "categories"
SET "name" = 'ERP', "updated_at" = NOW() AT TIME ZONE 'UTC'
WHERE lower("name") = 'aplikasi'
  AND NOT EXISTS (SELECT 1 FROM "categories" WHERE lower("name") = 'erp');

-- Step 2: an "ERP" row existed before, so "Aplikasi" is still there. Point its tickets to the "ERP" row.
-- A data move, not an action of a person: version, updated_at, and the history stay as they are.
UPDATE "tickets" AS t
SET "category_id" = erp."id"
FROM "categories" AS app, "categories" AS erp
WHERE lower(app."name") = 'aplikasi'
  AND lower(erp."name") = 'erp'
  AND t."category_id" = app."id";

-- Step 3: add each of the five names that is missing. A row that exists keeps its id and its tickets.
INSERT INTO "categories" ("id", "name", "sort_order", "is_active", "created_at", "updated_at") VALUES
  (gen_random_uuid()::text, 'ERP', 1, true, NOW() AT TIME ZONE 'UTC', NOW() AT TIME ZONE 'UTC'),
  (gen_random_uuid()::text, 'POS', 2, true, NOW() AT TIME ZONE 'UTC', NOW() AT TIME ZONE 'UTC'),
  (gen_random_uuid()::text, 'HRIS', 3, true, NOW() AT TIME ZONE 'UTC', NOW() AT TIME ZONE 'UTC'),
  (gen_random_uuid()::text, 'DRP', 4, true, NOW() AT TIME ZONE 'UTC', NOW() AT TIME ZONE 'UTC'),
  (gen_random_uuid()::text, 'Lainnya', 5, true, NOW() AT TIME ZONE 'UTC', NOW() AT TIME ZONE 'UTC')
ON CONFLICT ((lower("name"))) DO NOTHING;

-- Step 4: the five rows get their spelling, the order 1 to 5, and the active status of BR42.
UPDATE "categories" AS c
SET "name" = v."name", "sort_order" = v."sort_order", "is_active" = true, "updated_at" = NOW() AT TIME ZONE 'UTC'
FROM (VALUES ('ERP', 1), ('POS', 2), ('HRIS', 3), ('DRP', 4), ('Lainnya', 5)) AS v("name", "sort_order")
WHERE lower(c."name") = lower(v."name");

-- Step 5: the old device and network categories, and an "Aplikasi" left by step 2, become inactive after Lainnya.
UPDATE "categories" AS c
SET "is_active" = false, "sort_order" = v."sort_order", "updated_at" = NOW() AT TIME ZONE 'UTC'
FROM (VALUES ('akun dan akses', 6), ('jaringan', 7), ('perangkat kerja', 8), ('aplikasi', 9)) AS v("key", "sort_order")
WHERE lower(c."name") = v."key";
