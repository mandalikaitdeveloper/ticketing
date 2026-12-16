import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Client } from "pg";
import { env } from "../../config/env.js";

// Run only this path: bun run --cwd apps/api test:migration (L120).
// Proves migration ticket_dashboard on the real migrated database: it adds one index, `tickets (resolved_at)`, and nothing else.
const MIGRATION_SQL = join(import.meta.dir, "../../../prisma/migrations/20261216190000_ticket_dashboard/migration.sql");
const client = new Client({ connectionString: env.DATABASE_URL });

beforeAll(async () => {
    await client.connect();
});
afterAll(async () => {
    await client.end();
});

/** The statements of the file, without comment lines and empty lines. */
const statements = (): string[] =>
    readFileSync(MIGRATION_SQL, "utf8")
        .split("\n")
        .filter((line) => !line.trim().startsWith("--"))
        .join("\n")
        .split(";")
        .map((statement) => statement.trim())
        .filter((statement) => statement.length > 0);

describe("migration ticket_dashboard (index for the 30-day resolution-time read)", () => {
    it("tickets holds an index whose first column is resolved_at (flow.md → Resolution-time read)", async () => {
        const { rows } = await client.query<{ indexname: string; first_column: string }>(
            `SELECT i.relname AS indexname, a.attname AS first_column
               FROM pg_index x
               JOIN pg_class i ON i.oid = x.indexrelid
               JOIN pg_class t ON t.oid = x.indrelid
               JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = x.indkey[0]
              WHERE t.relname = 'tickets' AND x.indisvalid AND a.attname = 'resolved_at'`,
        );
        expect(rows.length).toBeGreaterThanOrEqual(1);
        expect(rows.map((row) => row.indexname)).toContain("tickets_resolved_at_idx");
    });

    it("the index is a plain btree on one column, not unique and not partial", async () => {
        const { rows } = await client.query<{ indexdef: string }>(
            "SELECT indexdef FROM pg_indexes WHERE tablename = 'tickets' AND indexname = 'tickets_resolved_at_idx'",
        );
        expect(rows).toHaveLength(1);
        expect(rows[0]!.indexdef).toBe("CREATE INDEX tickets_resolved_at_idx ON public.tickets USING btree (resolved_at)");
    });

    it("the migration file holds one CREATE INDEX statement and no table, column, constraint, or enum change", () => {
        const list = statements();
        expect(list).toHaveLength(1);
        expect(list[0]).toMatch(/^CREATE INDEX "tickets_resolved_at_idx" ON "tickets"\("resolved_at"\)$/);
        const text = list.join(" ").toUpperCase();
        for (const word of ["CREATE TABLE", "ALTER TABLE", "ADD COLUMN", "ADD CONSTRAINT", "CREATE TYPE", "ALTER TYPE", "DROP "]) {
            expect(text).not.toContain(word);
        }
    });
});
