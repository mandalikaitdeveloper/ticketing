import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Client } from "pg";
import { env } from "../../config/env.js";

// Run only this path: bun test --serial src/test/migration/directory-tables.migration.test.ts
// Proves the hand SQL of migration ticket_roles_department on the real migrated tables (L021):
// the five seed categories (AC26), the blank CHECKs, the unique keys, and the RESTRICT foreign key.
const client = new Client({ connectionString: env.DATABASE_URL });

beforeAll(async () => {
    await client.connect();
});
afterAll(async () => {
    await client.end();
});

/** Run one statement inside a transaction that always rolls back, so no case leaves a row. Returns the Postgres error, if any. */
async function attempt(sql: string, values: unknown[] = []): Promise<{ code?: string; constraint?: string } | null> {
    await client.query("BEGIN");
    try {
        await client.query(sql, values);
        return null;
    } catch (error) {
        const pgError = error as { code?: string; constraint?: string };
        return { code: pgError.code, constraint: pgError.constraint };
    } finally {
        await client.query("ROLLBACK");
    }
}

const NOW = "NOW() AT TIME ZONE 'UTC'";
const insertDepartment = (slug: string, displayName: string | null) =>
    attempt(
        `INSERT INTO departments (id, slug, display_name, created_at, updated_at) VALUES (gen_random_uuid()::text, $1, $2, ${NOW}, ${NOW})`,
        [slug, displayName],
    );
const insertPerson = (sub: string, name: string) =>
    attempt(
        `INSERT INTO persons (id, sub, email, name, is_system, last_login_at, created_at, updated_at)
         VALUES (gen_random_uuid()::text, $1, 'p@test.local', $2, false, ${NOW}, ${NOW}, ${NOW})`,
        [sub, name],
    );
const insertCategory = (name: string) =>
    attempt(
        `INSERT INTO categories (id, name, sort_order, is_active, created_at, updated_at) VALUES (gen_random_uuid()::text, $1, 6, true, ${NOW}, ${NOW})`,
        [name],
    );

describe("directory tables migration (ticket_roles_department)", () => {
    it("AC26: the S1 migration seeds the five categories of BR17, all active, in order", () => {
        // A file check, because the stored rows depend on the run: the category move of ticket BR42 renames and
        // deactivates them, and resetDatabase() of ticket-notification.migration.test.ts restores them. The final
        // list after every migration is proved by ticket-software-types.migration.test.ts (ticket AC74, AC76).
        const sql = readFileSync(join(import.meta.dir, "../../../prisma/migrations/20261216101635_ticket_roles_department/migration.sql"), "utf8");
        const seed = [...sql.matchAll(/\(gen_random_uuid\(\)::text, '([^']+)', (\d+), (true|false),/g)].map((m) => [m[1], Number(m[2]), m[3]]);
        expect(seed).toEqual([
            ["Akun dan akses", 1, "true"], ["Aplikasi", 2, "true"], ["Jaringan", 3, "true"], ["Perangkat kerja", 4, "true"], ["Lainnya", 5, "true"],
        ]);
    });

    it("seeds no department and no person", async () => {
        const { rows } = await client.query<{ departments: string; persons: string }>(
            "SELECT (SELECT count(*) FROM departments)::text AS departments, (SELECT count(*) FROM persons)::text AS persons",
        );
        expect(rows[0]).toEqual({ departments: "0", persons: "0" });
    });

    it.each([
        ["a blank department slug", () => insertDepartment("   ", null), "departments_slug_not_blank"],
        ["a blank department display name", () => insertDepartment("blank-name", " \t "), "departments_display_name_not_blank"],
        ["a blank person sub", () => insertPerson("  ", "Name"), "persons_sub_not_blank"],
        ["a blank person name", () => insertPerson("blank-name-sub", " \t"), "persons_name_not_blank"],
        ["a blank category name", () => insertCategory("   "), "categories_name_not_blank"],
    ])("refuses %s with its named CHECK", async (_label, run, constraint) => {
        expect(await run()).toEqual({ code: "23514", constraint });
    });

    it("accepts a department without a display name and a normal person", async () => {
        expect(await insertDepartment("ok-slug", null)).toBeNull();
        expect(await insertPerson("ok-sub", "Ok Name")).toBeNull();
    });

    it("keeps department.slug unique", async () => {
        await client.query("BEGIN");
        try {
            await client.query(
                `INSERT INTO departments (id, slug, created_at, updated_at) VALUES ('d1', 'dup-slug', ${NOW}, ${NOW})`,
            );
            await expect(
                client.query(`INSERT INTO departments (id, slug, created_at, updated_at) VALUES ('d2', 'dup-slug', ${NOW}, ${NOW})`),
            ).rejects.toMatchObject({ code: "23505", constraint: "departments_slug_key" });
        } finally {
            await client.query("ROLLBACK");
        }
    });

    it("keeps person.sub unique", async () => {
        await client.query("BEGIN");
        try {
            const insert = (id: string) =>
                client.query(
                    `INSERT INTO persons (id, sub, email, name, is_system, last_login_at, created_at, updated_at)
                     VALUES ($1, 'dup-sub', 'p@test.local', 'P', false, ${NOW}, ${NOW}, ${NOW})`,
                    [id],
                );
            await insert("p1");
            await expect(insert("p2")).rejects.toMatchObject({ code: "23505", constraint: "persons_sub_key" });
        } finally {
            await client.query("ROLLBACK");
        }
    });

    it("keeps the category name unique without regard to case", async () => {
        expect(await insertCategory("JARINGAN")).toEqual({ code: "23505", constraint: "categories_name_lower_key" });
    });

    it("restricts the delete of a department that a person points to", async () => {
        await client.query("BEGIN");
        try {
            await client.query(`INSERT INTO departments (id, slug, created_at, updated_at) VALUES ('dept-r', 'restrict-slug', ${NOW}, ${NOW})`);
            await client.query(
                `INSERT INTO persons (id, sub, email, name, is_system, department_id, last_login_at, created_at, updated_at)
                 VALUES ('person-r', 'restrict-sub', 'p@test.local', 'P', false, 'dept-r', ${NOW}, ${NOW}, ${NOW})`,
            );
            const error = (await client.query("DELETE FROM departments WHERE id = 'dept-r'").then(
                () => null,
                (caught: { code?: string; constraint?: string }) => ({ code: caught.code, constraint: caught.constraint }),
            ));
            // Postgres 16 (CI) reports a RESTRICT delete as 23503 (foreign_key_violation); a newer local server reports 23001
            // (restrict_violation). The rule itself is proven by `delete_rule = RESTRICT` below, so accept both codes (L065).
            expect(error?.constraint).toBe("persons_department_id_fkey");
            expect(["23001", "23503"]).toContain(error?.code ?? "no error");
        } finally {
            await client.query("ROLLBACK");
        }
    });

    it("declares the persons to departments foreign key as RESTRICT", async () => {
        const { rows } = await client.query<{ delete_rule: string }>(
            `SELECT rc.delete_rule FROM information_schema.referential_constraints rc
             WHERE rc.constraint_name = 'persons_department_id_fkey'`,
        );
        expect(rows).toEqual([{ delete_rule: "RESTRICT" }]);
    });
});
