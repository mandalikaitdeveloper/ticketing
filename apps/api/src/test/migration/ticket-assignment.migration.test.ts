import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Client } from "pg";
import { env } from "../../config/env.js";

// Run only this path: bun test --serial src/test/migration/ticket-assignment.migration.test.ts
// Proves the hand SQL, the keys, and the seed of migration ticket_assignment on the real migrated tables (L021).
// Every case runs in a transaction that rolls back, so no case leaves a row.
const MIGRATION_SQL = join(import.meta.dir, "../../../prisma/migrations/20261216151533_ticket_assignment/migration.sql");
const client = new Client({ connectionString: env.DATABASE_URL });

beforeAll(async () => {
    await client.connect();
});
afterAll(async () => {
    await client.end();
});

const NOW = "NOW() AT TIME ZONE 'UTC'";
const HASH = "a".repeat(64);

type Fixture = { requester: string; staff: string; category: string };

async function insertPerson(label: string): Promise<string> {
    const id = crypto.randomUUID();
    await client.query(
        `INSERT INTO persons (id, sub, email, name, is_system, holds_requester_key, holds_it_staff_key, holds_it_admin_key, last_login_at, created_at, updated_at)
         VALUES ($1, $2, $3, $4, false, true, false, false, ${NOW}, ${NOW}, ${NOW})`,
        [id, `sub-${id}`, `${label}-${id}@test.local`, label],
    );
    return id;
}

/** Insert a requester, a staff person, and read one seed category inside the open transaction. */
async function seedFixture(): Promise<Fixture> {
    const requester = await insertPerson("Rina");
    const staff = await insertPerson("Staff");
    const { rows } = await client.query<{ id: string }>("SELECT id FROM categories ORDER BY sort_order LIMIT 1");
    return { requester, staff, category: rows[0]!.id };
}

type Assignment = { assignee?: string | null; priority?: "high" | "medium" | "low" | null; target?: boolean };

/** Insert one ticket. `target: true` writes a target time. A field of `assignment` that is absent stays NULL. */
async function insertTicket(fixture: Fixture, assignment: Assignment = {}): Promise<number> {
    const { rows } = await client.query<{ number: number }>(
        `INSERT INTO tickets (requester_id, category_id, type, title, description, idempotency_key, request_hash, assignee_id, priority, target_at, created_at, updated_at)
         VALUES ($1, $2, 'incident', 'Printer error', 'The printer does not start.', $3, $4, $5, $6::"TicketPriority", ${assignment.target ? "NOW()" : "NULL"}, ${NOW}, ${NOW})
         RETURNING number`,
        [fixture.requester, fixture.category, crypto.randomUUID(), HASH, assignment.assignee ?? null, assignment.priority ?? null],
    );
    return rows[0]!.number;
}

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

const COMPLETE = { priority: "high", target: true } as const;

describe("ticket assignment migration (ticket_assignment)", () => {
    it("creates the table ticket_target_defaults and the column tickets.assignee_id", async () => {
        const tables = await client.query<{ table_name: string }>(
            "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'ticket_target_defaults'",
        );
        const columns = await client.query<{ column_name: string; is_nullable: string }>(
            "SELECT column_name, is_nullable FROM information_schema.columns WHERE table_name = 'tickets' AND column_name = 'assignee_id'",
        );
        expect(tables.rows).toEqual([{ table_name: "ticket_target_defaults" }]);
        expect(columns.rows).toEqual([{ column_name: "assignee_id", is_nullable: "YES" }]);
    });

    it("accepts a ticket with all three assignment values (BR4)", async () => {
        expect(await inRollback(async (fixture) => insertTicket(fixture, { assignee: fixture.staff, ...COMPLETE }))).toBeNull();
    });

    it("accepts a ticket with none of the three values (BR19)", async () => {
        expect(await inRollback((fixture) => insertTicket(fixture))).toBeNull();
    });

    it.each([
        ["only the assignee", (staff: string): Assignment => ({ assignee: staff })],
        ["only the priority", (): Assignment => ({ priority: "high" })],
        ["only the target", (): Assignment => ({ target: true })],
        ["the assignee and the priority", (staff: string): Assignment => ({ assignee: staff, priority: "low" })],
        ["the assignee and the target", (staff: string): Assignment => ({ assignee: staff, target: true })],
        ["the priority and the target", (): Assignment => ({ priority: "medium", target: true })],
    ])("refuses %s with tickets_assignment_complete", async (_label, make) => {
        const failure = await inRollback((fixture) => insertTicket(fixture, make(fixture.staff)));
        expect(failure).toEqual({ code: "23514", constraint: "tickets_assignment_complete" });
    });

    it("refuses an update that clears only one of the three values", async () => {
        const failure = await inRollback(async (fixture) => {
            const number = await insertTicket(fixture, { assignee: fixture.staff, ...COMPLETE });
            await client.query("UPDATE tickets SET assignee_id = NULL WHERE number = $1", [number]);
        });
        expect(failure).toEqual({ code: "23514", constraint: "tickets_assignment_complete" });
    });

    it("restricts the delete of a person with an assigned ticket (BR19)", async () => {
        const failure = await inRollback(async (fixture) => {
            await insertTicket(fixture, { assignee: fixture.staff, ...COMPLETE });
            await client.query("DELETE FROM persons WHERE id = $1", [fixture.staff]);
        });
        // Postgres 16 (CI) reports a RESTRICT delete as 23503; a newer local server reports 23001 (as in ticket-tables.migration.test.ts).
        expect(["23001", "23503"]).toContain(failure?.code ?? "no error");
        expect(failure?.constraint).toBe("tickets_assignee_id_fkey");
    });

    it("declares tickets_assignee_id_fkey as RESTRICT", async () => {
        const { rows } = await client.query<{ constraint_name: string; delete_rule: string }>(
            `SELECT constraint_name, delete_rule FROM information_schema.referential_constraints
             WHERE constraint_schema = 'public' AND constraint_name = 'tickets_assignee_id_fkey'`,
        );
        expect(rows).toEqual([{ constraint_name: "tickets_assignee_id_fkey", delete_rule: "RESTRICT" }]);
    });

    it("creates the two new indexes", async () => {
        const { rows } = await client.query<{ indexname: string }>(
            `SELECT indexname FROM pg_indexes WHERE schemaname = 'public' AND tablename = 'tickets'
             AND indexname IN ('tickets_assignee_id_status_idx', 'tickets_status_number_idx') ORDER BY indexname`,
        );
        expect(rows.map((row) => row.indexname)).toEqual(["tickets_assignee_id_status_idx", "tickets_status_number_idx"]);
    });

    it("adds the five TicketChangeType values", async () => {
        const { rows } = await client.query<{ enumlabel: string }>(
            `SELECT e.enumlabel FROM pg_enum e JOIN pg_type t ON t.oid = e.enumtypid
             WHERE t.typname = 'TicketChangeType' AND e.enumlabel IN ('assigned', 'reassigned', 'rejected', 'reclassified', 'reprioritized')
             ORDER BY e.enumlabel`,
        );
        expect(rows.map((row) => row.enumlabel)).toEqual(["assigned", "reassigned", "reclassified", "rejected", "reprioritized"]);
    });

    it("holds the three default rows 8, 24, and 48 (AC27)", async () => {
        const { rows } = await client.query<{ priority: string; resolution_hours: number }>(
            "SELECT priority::text AS priority, resolution_hours FROM ticket_target_defaults ORDER BY priority",
        );
        expect(rows).toEqual([
            { priority: "high", resolution_hours: 8 },
            { priority: "low", resolution_hours: 48 },
            { priority: "medium", resolution_hours: 24 },
        ]);
    });

    it.each([[0, "refuses"], [721, "refuses"], [-5, "refuses"], [1, "accepts"], [720, "accepts"]] as const)(
        "the range CHECK %s hours: %s (AC29, data side)",
        async (hours, outcome) => {
            await client.query("BEGIN");
            let failure: PgFailure | null = null;
            try {
                await client.query("UPDATE ticket_target_defaults SET resolution_hours = $1 WHERE priority = 'high'", [hours]);
            } catch (error) {
                const caught = error as PgFailure;
                failure = { code: caught.code, constraint: caught.constraint };
            } finally {
                await client.query("ROLLBACK");
            }
            expect(failure).toEqual(outcome === "refuses" ? { code: "23514", constraint: "ticket_target_defaults_hours_range" } : null);
        },
    );

    it("keeps one row for each priority (primary key)", async () => {
        await client.query("BEGIN");
        let code: string | undefined;
        try {
            await client.query("INSERT INTO ticket_target_defaults (priority, resolution_hours, updated_at) VALUES ('high', 5, NOW())");
        } catch (error) {
            code = (error as PgFailure).code;
        } finally {
            await client.query("ROLLBACK");
        }
        expect(code).toBe("23505");
    });

    it("changes no existing row: the migration holds no UPDATE or DELETE on tickets", () => {
        const sql = readFileSync(MIGRATION_SQL, "utf8");
        expect(sql).not.toMatch(/UPDATE\s+"?tickets"?/i);
        expect(sql).not.toMatch(/DELETE\s+FROM\s+"?tickets"?/i);
    });
});
