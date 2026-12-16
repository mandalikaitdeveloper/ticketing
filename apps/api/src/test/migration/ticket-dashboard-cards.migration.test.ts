import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Client } from "pg";
import { env } from "../../config/env.js";

// Run only this path: bun run --cwd apps/api test:migration (L120).
// Proves the indexes of migration ticket_dashboard_cards on the real migrated tables (L021). The migration is index-only (data.md → Models).
const MIGRATION_SQL = join(import.meta.dir, "../../../prisma/migrations/20261216180000_ticket_dashboard_cards/migration.sql");
const client = new Client({ connectionString: env.DATABASE_URL });

beforeAll(async () => {
    await client.connect();
});
afterAll(async () => {
    await client.end();
});

type IndexRow = { indexname: string; indexdef: string };

const ticketIndexes = async (): Promise<IndexRow[]> => {
    const { rows } = await client.query<IndexRow>("SELECT indexname, indexdef FROM pg_indexes WHERE schemaname = current_schema() AND tablename = 'tickets'");
    return rows;
};

describe("migration ticket_dashboard_cards", () => {
    it("holds an index on tickets (status, target_at) for the late read (BR3, BR4)", async () => {
        const defs = (await ticketIndexes()).map((row) => row.indexdef);

        expect(defs.some((def) => /\(status, target_at\)/.test(def))).toBe(true);
    });

    it("holds an index that starts with first_responded_at for the 30-day read (BR8)", async () => {
        const defs = (await ticketIndexes()).map((row) => row.indexdef);

        expect(defs.some((def) => /\(first_responded_at(,|\))/.test(def))).toBe(true);
    });

    it("adds no table, column, constraint, or enum value: every statement is a CREATE INDEX on tickets", () => {
        const statements = readFileSync(MIGRATION_SQL, "utf8")
            .split("\n")
            .filter((line) => line.trim() !== "" && !line.trim().startsWith("--"))
            .join("\n")
            .split(";")
            .map((statement) => statement.trim())
            .filter((statement) => statement !== "");

        expect(statements.length).toBeGreaterThan(0);
        for (const statement of statements) {
            expect(statement).toMatch(/^CREATE (UNIQUE )?INDEX "[a-z_]+" ON "tickets"\(/);
        }
        expect(statements.join(" ")).not.toMatch(/\b(DROP|ALTER|ADD COLUMN|ADD CONSTRAINT|CREATE TABLE|CREATE TYPE)\b/i);
    });
});
