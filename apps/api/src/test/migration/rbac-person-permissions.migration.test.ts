import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { Client } from "pg";
import { env } from "../../config/env.js";
import { PRESET_IT_ADMIN, PRESET_IT_STAFF, PRESET_REQUESTER } from "@ticketing/shared/rbac/permission-presets";

// Run only this path: bun test --serial src/test/migration/rbac-person-permissions.migration.test.ts
// Proves the hand SQL of migration rbac_person_permissions on the real migrated tables (L021): the CHECK, the
// cascade, the primary key, and the backfill of README BR16 (AC21). The flags are dropped by the migration, so the
// backfill case adds them back inside a transaction that always rolls back, then runs the statement of the file.
const client = new Client({ connectionString: env.DATABASE_URL });
const MIGRATIONS = join(import.meta.dir, "../../../prisma/migrations");

beforeAll(async () => {
    await client.connect();
});
afterAll(async () => {
    await client.end();
});

const NOW = "NOW() AT TIME ZONE 'UTC'";
const insertPerson = (id: string, flags = "") =>
    client.query(
        `INSERT INTO persons (id, sub, email, name, is_system, last_login_at, created_at, updated_at${flags ? ", holds_requester_key, holds_it_staff_key, holds_it_admin_key" : ""})
         VALUES ($1, $2, 'p@test.local', 'P', false, ${NOW}, ${NOW}, ${NOW}${flags ? `, ${flags}` : ""})`,
        [id, `sub-${id}`],
    );

/** Run a body inside a transaction that always rolls back. Returns the Postgres error, if any. */
async function inRollback<T>(body: () => Promise<T>): Promise<{ value?: T; error?: { code?: string; constraint?: string } }> {
    await client.query("BEGIN");
    try {
        return { value: await body() };
    } catch (error) {
        const pgError = error as { code?: string; constraint?: string };
        return { error: { code: pgError.code, constraint: pgError.constraint } };
    } finally {
        await client.query("ROLLBACK");
    }
}

function backfillStatement(): string {
    const folder = readdirSync(MIGRATIONS).find((name) => name.endsWith("_rbac_person_permissions"));
    if (!folder) throw new Error("migration rbac_person_permissions not found");
    const sql = readFileSync(join(MIGRATIONS, folder, "migration.sql"), "utf8");
    const start = sql.indexOf('INSERT INTO "person_permissions"');
    const end = sql.indexOf("ON CONFLICT DO NOTHING;", start);
    if (start < 0 || end < 0) throw new Error("backfill statement not found");
    return sql.slice(start, end + "ON CONFLICT DO NOTHING;".length);
}

const keysOf = async (id: string) =>
    (await client.query<{ permission_key: string }>("SELECT permission_key FROM person_permissions WHERE person_id = $1", [id])).rows
        .map((row) => row.permission_key)
        .sort();

describe("rbac_person_permissions migration", () => {
    it("the three flag columns are gone from persons", async () => {
        const { rows } = await client.query("SELECT column_name FROM information_schema.columns WHERE table_name = 'persons' AND column_name LIKE 'holds_%'");
        expect(rows).toEqual([]);
    });

    it("CHECK person_permissions_key_prefix refuses a key outside the ticketing prefix", async () => {
        const result = await inRollback(async () => {
            await insertPerson("mig-rbac-chk");
            await client.query("INSERT INTO person_permissions (person_id, permission_key) VALUES ('mig-rbac-chk', 'erp:other:key')");
        });
        expect(result.error).toEqual({ code: "23514", constraint: "person_permissions_key_prefix" });
    });

    it("accepts a ticketing key and refuses the same key twice for one person (primary key)", async () => {
        const result = await inRollback(async () => {
            await insertPerson("mig-rbac-pk");
            await client.query("INSERT INTO person_permissions (person_id, permission_key) VALUES ('mig-rbac-pk', 'ticketing:ticket:work')");
            await client.query("INSERT INTO person_permissions (person_id, permission_key) VALUES ('mig-rbac-pk', 'ticketing:ticket:work')");
        });
        expect(result.error?.code).toBe("23505");
    });

    it("deleting a person deletes its key rows (cascade)", async () => {
        const result = await inRollback(async () => {
            await insertPerson("mig-rbac-cas");
            await client.query("INSERT INTO person_permissions (person_id, permission_key) VALUES ('mig-rbac-cas', 'ticketing:ticket:work')");
            await client.query("DELETE FROM persons WHERE id = 'mig-rbac-cas'");
            return (await client.query("SELECT 1 FROM person_permissions WHERE person_id = 'mig-rbac-cas'")).rowCount;
        });
        expect(result.value).toBe(0);
    });

    it("AC21: the backfill gives each flag the keys of its preset, and two flags give the union", async () => {
        const result = await inRollback(async () => {
            await client.query("ALTER TABLE persons ADD COLUMN holds_requester_key boolean NOT NULL DEFAULT false, ADD COLUMN holds_it_staff_key boolean NOT NULL DEFAULT false, ADD COLUMN holds_it_admin_key boolean NOT NULL DEFAULT false");
            await insertPerson("mig-rbac-req", "true, false, false");
            await insertPerson("mig-rbac-stf", "false, true, false");
            await insertPerson("mig-rbac-adm", "false, false, true");
            await insertPerson("mig-rbac-eka", "true, true, false");
            await insertPerson("mig-rbac-non", "false, false, false");
            await client.query(backfillStatement());
            return {
                req: await keysOf("mig-rbac-req"),
                stf: await keysOf("mig-rbac-stf"),
                adm: await keysOf("mig-rbac-adm"),
                eka: await keysOf("mig-rbac-eka"),
                non: await keysOf("mig-rbac-non"),
            };
        });
        const sorted = (keys: readonly string[]) => [...keys].sort();
        expect(result.error).toBeUndefined();
        expect(result.value?.req).toEqual(sorted(PRESET_REQUESTER));
        expect(result.value?.stf).toEqual(sorted(PRESET_IT_STAFF));
        expect(result.value?.adm).toEqual(sorted(PRESET_IT_ADMIN));
        expect(result.value?.eka).toEqual(sorted([...new Set([...PRESET_REQUESTER, ...PRESET_IT_STAFF])]));
        expect(result.value?.non).toEqual([]);
    });
});
