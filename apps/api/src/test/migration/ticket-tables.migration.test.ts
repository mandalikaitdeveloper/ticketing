import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Client } from "pg";
import { env } from "../../config/env.js";

// Run only this path: bun test --serial src/test/migration/ticket-tables.migration.test.ts
// Proves the hand SQL and the keys of migration ticket_request on the real migrated tables (L021).
// Every case runs in a transaction that rolls back, so no case leaves a row and the number sequence is the only state.
const MIGRATION_SQL = join(import.meta.dir, "../../../prisma/migrations");
const client = new Client({ connectionString: env.DATABASE_URL });

beforeAll(async () => {
    await client.connect();
});
afterAll(async () => {
    await client.end();
});

const NOW = "NOW() AT TIME ZONE 'UTC'";
const HASH = "a".repeat(64);

type Fixture = { person: string; category: string };

/** Insert one person and read one seed category inside the open transaction. */
async function seedFixture(): Promise<Fixture> {
    const person = crypto.randomUUID();
    await client.query(
        `INSERT INTO persons (id, sub, email, name, is_system, holds_requester_key, holds_it_staff_key, holds_it_admin_key, last_login_at, created_at, updated_at)
         VALUES ($1, $2, 'p@test.local', 'Rina', false, true, false, false, ${NOW}, ${NOW}, ${NOW})`,
        [person, `sub-${person}`],
    );
    const { rows } = await client.query<{ id: string }>("SELECT id FROM categories ORDER BY sort_order LIMIT 1");
    return { person, category: rows[0]!.id };
}

type TicketValues = { title?: string; description?: string; version?: number; hash?: string; key?: string };

/** Insert one ticket and return its number. A field of `values` overrides the valid default. */
async function insertTicket(fixture: Fixture, values: TicketValues = {}): Promise<number> {
    const { rows } = await client.query<{ number: number }>(
        `INSERT INTO tickets (requester_id, category_id, type, title, description, version, idempotency_key, request_hash, created_at, updated_at)
         VALUES ($1, $2, 'incident', $3, $4, $5, $6, $7, ${NOW}, ${NOW}) RETURNING number`,
        [
            fixture.person, fixture.category, values.title ?? "Printer error", values.description ?? "The printer does not start.",
            values.version ?? 1, values.key ?? crypto.randomUUID(), values.hash ?? HASH,
        ],
    );
    return rows[0]!.number;
}

const insertChange = (ticket: number, actor: string, version: number) =>
    client.query(
        `INSERT INTO ticket_changes (ticket_number, type, version, actor_id, before, after, created_at)
         VALUES ($1, 'created', $2, $3, NULL, '{"status":"new"}'::jsonb, ${NOW})`,
        [ticket, version, actor],
    );

type PgFailure = { code?: string; constraint?: string };

/** Run `body` in a transaction that always rolls back. Returns the Postgres error of the body, or null. */
async function inRollback(body: (fixture: Fixture) => Promise<unknown>): Promise<PgFailure | null> {
    await client.query("BEGIN");
    try {
        await body(await seedFixture());
        return null;
    } catch (error) {
        const failure = error as PgFailure;
        return { code: failure.code, constraint: failure.constraint };
    } finally {
        await client.query("ROLLBACK");
    }
}

describe("ticket tables migration (ticket_request)", () => {
    it.each([
        ["a blank title", { title: "  \t\n " }, "tickets_title_not_blank"],
        ["a blank description", { description: " \n " }, "tickets_description_not_blank"],
        ["version 0", { version: 0 }, "tickets_version_positive"],
        ["a request hash that is not 64 hex characters", { hash: "xyz" }, "tickets_request_hash_format"],
        ["an uppercase request hash", { hash: "A".repeat(64) }, "tickets_request_hash_format"],
    ] satisfies [string, TicketValues, string][])("refuses %s with its named CHECK", async (_label, values, constraint) => {
        const failure = await inRollback((fixture) => insertTicket(fixture, values));
        expect(failure).toEqual({ code: "23514", constraint });
    });

    it("accepts a valid ticket", async () => {
        expect(await inRollback((fixture) => insertTicket(fixture))).toBeNull();
    });

    it("refuses a change with version 0 with its named CHECK", async () => {
        const failure = await inRollback(async (fixture) => {
            const number = await insertTicket(fixture);
            await insertChange(number, fixture.person, 0);
        });
        expect(failure).toEqual({ code: "23514", constraint: "ticket_changes_version_positive" });
    });

    it("keeps (requester_id, idempotency_key) unique", async () => {
        const key = crypto.randomUUID();
        const failure = await inRollback(async (fixture) => {
            await insertTicket(fixture, { key });
            await insertTicket(fixture, { key });
        });
        expect(failure).toEqual({ code: "23505", constraint: "tickets_requester_id_idempotency_key_key" });
    });

    it("lets another person use the same idempotency key", async () => {
        const key = crypto.randomUUID();
        const failure = await inRollback(async (fixture) => {
            await insertTicket(fixture, { key });
            const other = await seedFixture();
            await insertTicket(other, { key });
        });
        expect(failure).toBeNull();
    });

    it("keeps (ticket_number, version) unique in the history", async () => {
        const failure = await inRollback(async (fixture) => {
            const number = await insertTicket(fixture);
            await insertChange(number, fixture.person, 1);
            await insertChange(number, fixture.person, 1);
        });
        expect(failure).toEqual({ code: "23505", constraint: "ticket_changes_ticket_number_version_key" });
    });

    it("declares the five ticket keys of this migration as RESTRICT", async () => {
        const names = [
            "tickets_requester_id_fkey", "tickets_department_id_fkey", "tickets_category_id_fkey",
            "ticket_changes_ticket_number_fkey", "ticket_changes_actor_id_fkey",
        ];
        const { rows } = await client.query<{ constraint_name: string; delete_rule: string }>(
            `SELECT constraint_name, delete_rule FROM information_schema.referential_constraints
             WHERE constraint_schema = 'public' AND constraint_name = ANY($1) ORDER BY constraint_name`,
            [names],
        );
        expect(rows).toEqual([...names].sort().map((constraint_name) => ({ constraint_name, delete_rule: "RESTRICT" })));
    });

    it("starts the ticket number at 1 and raises it by 1 (BR6)", async () => {
        const { rows } = await client.query<{ start_value: string; increment_by: string }>(
            "SELECT start_value::text, increment_by::text FROM pg_sequences WHERE schemaname = 'public' AND sequencename = 'tickets_number_seq'",
        );
        expect(rows).toEqual([{ start_value: "1", increment_by: "1" }]);

        await client.query("BEGIN");
        try {
            const fixture = await seedFixture();
            const first = await insertTicket(fixture);
            const second = await insertTicket(fixture);
            expect(second).toBeGreaterThan(first);
        } finally {
            await client.query("ROLLBACK");
        }
    });

    it("inserts no row in the migration SQL", () => {
        const sql = readFileSync(join(MIGRATION_SQL, "20261216131649_ticket_request/migration.sql"), "utf8");
        expect(sql).not.toMatch(/INSERT\s+INTO/i);
    });

    it("refuses to delete a person that has a ticket (BR11, AC45 data side)", async () => {
        await client.query("BEGIN");
        try {
            const fixture = await seedFixture();
            await insertTicket(fixture);
            const failure = await client.query("DELETE FROM persons WHERE id = $1", [fixture.person]).then(
                () => null,
                (caught: PgFailure) => ({ code: caught.code, constraint: caught.constraint }),
            );
            // Postgres 16 (CI) reports a RESTRICT delete as 23503 (foreign_key_violation); a newer local server reports 23001
            // (restrict_violation). The rule itself is proven by `delete_rule = RESTRICT` above, so accept both codes (L065).
            expect(failure?.constraint).toBe("tickets_requester_id_fkey");
            expect(["23001", "23503"]).toContain(failure?.code ?? "no error");
        } finally {
            await client.query("ROLLBACK");
        }
    });
});
