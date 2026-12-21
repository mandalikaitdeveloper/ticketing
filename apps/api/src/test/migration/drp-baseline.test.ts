import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { Client } from "pg";
import { env } from "../../config/env.js";

// Run only this path: bun test --serial src/test/migration/drp-baseline.test.ts
// The baseline migration creates the five DRP tables. ticket_roles_department adds the directory tables.
// The later migration remove_integration_api drops the two integration tables and their enum, so three baseline tables stay.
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
// The baseline also created integration_api_keys and integration_clients; remove_integration_api drops them (BR4).
const BASELINE_TABLES = ["logging_activities", "refresh_tokens", "sso_sessions"];
const DROPPED_INTEGRATION_TABLES = ["integration_api_keys", "integration_clients"];
const DIRECTORY_TABLES = ["categories", "departments", "persons"];
// S2 group (ticket_request). The foreign keys of these tables are listed by constraint name below,
// because later slices add keys to `tickets` (for example the assignee).
const TICKET_TABLES = ["ticket_changes", "tickets"];
const TICKET_FOREIGN_KEYS = [
    "ticket_changes_actor_id_fkey",
    "ticket_changes_ticket_number_fkey",
    "tickets_category_id_fkey",
    "tickets_department_id_fkey",
    "tickets_requester_id_fkey",
];
// S3 group (ticket_reply_attachment): four tables, six keys.
const REPLY_TABLES = ["storage_cleanup", "ticket_attachment_links", "ticket_attachments", "ticket_replies"];
const REPLY_FOREIGN_KEYS = [
    "ticket_attachment_links_attachment_id_fkey",
    "ticket_attachment_links_person_id_fkey",
    "ticket_attachments_reply_id_ticket_number_fkey",
    "ticket_attachments_ticket_number_fkey",
    "ticket_replies_sender_id_fkey",
    "ticket_replies_ticket_number_fkey",
];
// S8 group (ticket_holiday_category): one table, no foreign key.
const HOLIDAY_TABLES = ["holidays"];
const OWN_TABLES = [...BASELINE_TABLES, ...DIRECTORY_TABLES].sort();
const OWN_AND_TICKET_TABLES = [...OWN_TABLES, ...TICKET_TABLES].sort();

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

    it("keeps the three baseline tables, the three directory tables, and the two ticket tables", async () => {
        const { rows } = await client.query<{ table_name: string }>(
            `SELECT table_name FROM information_schema.tables
             WHERE table_schema = 'public' AND table_type = 'BASE TABLE' AND table_name = ANY($1)
             ORDER BY table_name`,
            [OWN_AND_TICKET_TABLES],
        );
        expect(rows.map((row) => row.table_name)).toEqual(OWN_AND_TICKET_TABLES);
    });

    it("restricts the five foreign keys of the ticket tables", async () => {
        const { rows } = await client.query<{ constraint_name: string; delete_rule: string }>(
            `SELECT constraint_name, delete_rule FROM information_schema.referential_constraints
             WHERE constraint_schema = 'public' AND constraint_name = ANY($1)
             ORDER BY constraint_name`,
            [TICKET_FOREIGN_KEYS],
        );
        expect(rows).toEqual(TICKET_FOREIGN_KEYS.map((constraint_name) => ({ constraint_name, delete_rule: "RESTRICT" })));
    });

    it("creates the four reply and attachment tables (S3)", async () => {
        const { rows } = await client.query<{ table_name: string }>(
            `SELECT table_name FROM information_schema.tables
             WHERE table_schema = 'public' AND table_type = 'BASE TABLE' AND table_name = ANY($1)
             ORDER BY table_name`,
            [REPLY_TABLES],
        );
        expect(rows.map((row) => row.table_name)).toEqual(REPLY_TABLES);
    });

    it("restricts the six foreign keys of the reply and attachment tables (S3)", async () => {
        const { rows } = await client.query<{ constraint_name: string; delete_rule: string }>(
            `SELECT constraint_name, delete_rule FROM information_schema.referential_constraints
             WHERE constraint_schema = 'public' AND constraint_name = ANY($1)
             ORDER BY constraint_name`,
            [REPLY_FOREIGN_KEYS],
        );
        expect(rows).toEqual(REPLY_FOREIGN_KEYS.map((constraint_name) => ({ constraint_name, delete_rule: "RESTRICT" })));
    });

    it("creates the table holidays (S8) and gives it no foreign key", async () => {
        const tables = await client.query<{ table_name: string }>(
            `SELECT table_name FROM information_schema.tables
             WHERE table_schema = 'public' AND table_type = 'BASE TABLE' AND table_name = ANY($1)
             ORDER BY table_name`,
            [HOLIDAY_TABLES],
        );
        const keys = await client.query<{ constraint_name: string }>(
            `SELECT constraint_name FROM information_schema.table_constraints
             WHERE table_schema = 'public' AND table_name = ANY($1) AND constraint_type = 'FOREIGN KEY'`,
            [HOLIDAY_TABLES],
        );
        expect(tables.rows.map((row) => row.table_name)).toEqual(HOLIDAY_TABLES);
        expect(keys.rows).toEqual([]);
    });

    it("drops the two integration tables and the enum IntegrationClientStatus (remove_integration_api, AC8)", async () => {
        const tables = await client.query<{ table_name: string }>(
            `SELECT table_name FROM information_schema.tables
             WHERE table_schema = 'public' AND table_name = ANY($1)`,
            [DROPPED_INTEGRATION_TABLES],
        );
        const enums = await client.query<{ typname: string }>(
            `SELECT t.typname FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace
             WHERE n.nspname = 'public' AND t.typname = 'IntegrationClientStatus'`,
        );
        expect(tables.rows).toEqual([]);
        expect(enums.rows).toEqual([]);
    });

    it("cascades refresh tokens with their session, and restricts persons with their department", async () => {
        const { rows } = await client.query<{ table_name: string; delete_rule: string }>(
            `SELECT tc.table_name, rc.delete_rule
             FROM information_schema.table_constraints tc
             JOIN information_schema.referential_constraints rc ON rc.constraint_name = tc.constraint_name
             WHERE tc.constraint_type = 'FOREIGN KEY' AND tc.table_schema = 'public' AND tc.table_name = ANY($1)
             ORDER BY tc.table_name`,
            [OWN_TABLES],
        );
        expect(rows).toEqual([
            { table_name: "persons", delete_rule: "RESTRICT" },
            { table_name: "refresh_tokens", delete_rule: "CASCADE" },
        ]);
    });
});
