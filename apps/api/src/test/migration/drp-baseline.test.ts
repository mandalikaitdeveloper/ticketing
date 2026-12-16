import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { Client } from "pg";
import { env } from "../../config/env.js";

// Run only this path: bun test --serial src/test/migration/drp-baseline.test.ts
// The baseline migration creates the five DRP tables. ticket_roles_department adds the directory tables.
const API_ROOT = join(import.meta.dir, "../../..");
const MIGRATIONS = join(API_ROOT, "prisma/migrations");
const client = new Client({ connectionString: env.DATABASE_URL });

beforeAll(async () => {
    await client.connect();
});
afterAll(async () => {
    await client.end();
});

// Later slices add their own tables and migrations (ticket, notification, ...). Each assertion below names the
// tables of the baseline and of ticket_roles_department, so another slice edits its own group and never this one.
const BASELINE_TABLES = ["integration_api_keys", "integration_clients", "logging_activities", "refresh_tokens", "sso_sessions"];
const DIRECTORY_TABLES = ["categories", "departments", "persons"];
const OWN_TABLES = [...BASELINE_TABLES, ...DIRECTORY_TABLES].sort();

describe("drp baseline migration", () => {
    it("is the first migration folder and the directory migration follows it", () => {
        const names = readdirSync(MIGRATIONS, { withFileTypes: true })
            .filter((entry) => entry.isDirectory())
            .map((entry) => entry.name)
            .sort();
        expect(names[0]).toMatch(/^\d{14}_drp_baseline$/);
        expect(names.filter((name) => /^\d{14}_ticket_roles_department$/.test(name))).toHaveLength(1);
        expect(names.indexOf(names.find((name) => name.endsWith("_ticket_roles_department"))!)).toBe(1);
    });

    it("leaves an empty diff between the migrated database and schema.prisma", async () => {
        // The prisma config reads DATABASE_URL; the migration suite runs on a migrated _test database.
        const proc = Bun.spawn(
            ["bunx", "prisma", "migrate", "diff", "--from-config-datasource", "--to-schema", "prisma/schema.prisma", "--exit-code"],
            { cwd: API_ROOT, env: process.env, stdout: "pipe", stderr: "pipe" },
        );
        const [stdout, stderr, code] = await Promise.all([
            new Response(proc.stdout).text(), new Response(proc.stderr).text(), proc.exited,
        ]);
        // --exit-code: 0 = empty diff, 2 = a diff, 1 = an error.
        expect({ code, output: code === 0 ? "" : stdout + stderr }).toEqual({ code: 0, output: "" });
    }, 60_000);

    it("creates the five baseline tables and the three directory tables", async () => {
        const { rows } = await client.query<{ table_name: string }>(
            `SELECT table_name FROM information_schema.tables
             WHERE table_schema = 'public' AND table_type = 'BASE TABLE' AND table_name = ANY($1)
             ORDER BY table_name`,
            [OWN_TABLES],
        );
        expect(rows.map((row) => row.table_name)).toEqual(OWN_TABLES);
    });

    it("cascades refresh tokens with their session, and restricts API keys with their client and persons with their department", async () => {
        const { rows } = await client.query<{ table_name: string; delete_rule: string }>(
            `SELECT tc.table_name, rc.delete_rule
             FROM information_schema.table_constraints tc
             JOIN information_schema.referential_constraints rc ON rc.constraint_name = tc.constraint_name
             WHERE tc.constraint_type = 'FOREIGN KEY' AND tc.table_schema = 'public' AND tc.table_name = ANY($1)
             ORDER BY tc.table_name`,
            [OWN_TABLES],
        );
        expect(rows).toEqual([
            { table_name: "integration_api_keys", delete_rule: "RESTRICT" },
            { table_name: "persons", delete_rule: "RESTRICT" },
            { table_name: "refresh_tokens", delete_rule: "CASCADE" },
        ]);
    });
});
