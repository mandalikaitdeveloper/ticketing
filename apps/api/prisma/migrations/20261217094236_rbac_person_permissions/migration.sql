-- RBAC per-action keys (docs/modules/rbac/data.md). The three holds_*_key flags of persons become key rows.
-- Order: table, index, FK, backfill (README BR16, reads the flags), CHECK, then the DROP of the flags last.

-- CreateTable
CREATE TABLE "person_permissions" (
    "person_id" TEXT NOT NULL,
    "permission_key" VARCHAR(100) NOT NULL,

    CONSTRAINT "person_permissions_pkey" PRIMARY KEY ("person_id","permission_key")
);

-- CreateIndex
CREATE INDEX "person_permissions_permission_key_idx" ON "person_permissions"("permission_key");

-- AddForeignKey
ALTER TABLE "person_permissions" ADD CONSTRAINT "person_permissions_person_id_fkey" FOREIGN KEY ("person_id") REFERENCES "persons"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Backfill (README BR16): each person gets the preset keys of its old flags; two flags give the union.
-- A literal key list, not an import (L096). Foundation keys are not backfilled: the next login writes them.
-- The bridge is exact only for a person that holds a pure preset. The next login replaces it with the real keys.
INSERT INTO "person_permissions" ("person_id", "permission_key")
SELECT p."id", k."permission_key"
FROM "persons" p
CROSS JOIN (VALUES
    ('requester', 'ticketing:ticket:create'),
    ('requester', 'ticketing:ticket:read-own'),
    ('requester', 'ticketing:ticket:update-own'),
    ('requester', 'ticketing:ticket:cancel-own'),
    ('requester', 'ticketing:ticket:reopen-own'),
    ('requester', 'ticketing:ticket:reply-own'),
    ('requester', 'ticketing:calendar:read'),
    ('requester', 'ticketing:notification:read'),
    ('requester', 'ticketing:category:read'),
    ('it_staff', 'ticketing:ticket:read-assigned'),
    ('it_staff', 'ticketing:ticket:reply-assigned'),
    ('it_staff', 'ticketing:ticket:work'),
    ('it_staff', 'ticketing:ticket:close-assigned'),
    ('it_staff', 'ticketing:calendar:read'),
    ('it_staff', 'ticketing:notification:read'),
    ('it_staff', 'ticketing:category:read'),
    ('it_admin', 'ticketing:ticket:read-all'),
    ('it_admin', 'ticketing:ticket:reply-all'),
    ('it_admin', 'ticketing:ticket:close-all'),
    ('it_admin', 'ticketing:ticket:assign'),
    ('it_admin', 'ticketing:ticket:reject'),
    ('it_admin', 'ticketing:ticket:reclassify'),
    ('it_admin', 'ticketing:calendar:read'),
    ('it_admin', 'ticketing:notification:read'),
    ('it_admin', 'ticketing:category:read'),
    ('it_admin', 'ticketing:category:manage'),
    ('it_admin', 'ticketing:dashboard:read'),
    ('it_admin', 'ticketing:holiday:read'),
    ('it_admin', 'ticketing:holiday:manage'),
    ('it_admin', 'ticketing:target-default:read'),
    ('it_admin', 'ticketing:target-default:manage'),
    ('it_admin', 'ticketing:department:read'),
    ('it_admin', 'ticketing:department:manage'),
    ('it_admin', 'ticketing:person:read')
) AS k("preset", "permission_key")
WHERE (k."preset" = 'requester' AND p."holds_requester_key")
   OR (k."preset" = 'it_staff' AND p."holds_it_staff_key")
   OR (k."preset" = 'it_admin' AND p."holds_it_admin_key")
ON CONFLICT DO NOTHING;

-- Hand SQL: CHECK person_permissions_key_prefix (schema.prisma cannot express it).
ALTER TABLE "person_permissions" ADD CONSTRAINT "person_permissions_key_prefix" CHECK ("permission_key" LIKE 'ticketing:%');

-- AlterTable
ALTER TABLE "persons" DROP COLUMN "holds_it_admin_key",
DROP COLUMN "holds_it_staff_key",
DROP COLUMN "holds_requester_key";
