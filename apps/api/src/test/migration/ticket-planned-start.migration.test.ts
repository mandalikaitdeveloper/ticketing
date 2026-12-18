import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { Client } from "pg";
import { env } from "../../config/env.js";

// Run only this path: bun run --cwd apps/api test:migration (L120).
// Proves the two CHECKs of migration ticket_planned_start on the real migrated table (L021, N8, ADR 0024 decision 1).
// Every case runs in a transaction that rolls back, so no case leaves a row.
const client = new Client({ connectionString: env.DATABASE_URL });

beforeAll(async () => {
    await client.connect();
});
afterAll(async () => {
    await client.end();
});

const NOW = "NOW() AT TIME ZONE 'UTC'";
const HASH = "b".repeat(64);

type Fixture = { requester: string; staff: string; category: string };
type PgFailure = { code?: string; constraint?: string };
type TicketRow = { status: "new" | "in_progress"; assigned: boolean; start: string | null; target: string | null };

async function insertPerson(label: string): Promise<string> {
    const id = crypto.randomUUID();
    await client.query(
        `INSERT INTO persons (id, sub, email, name, is_system, last_login_at, created_at, updated_at)
         VALUES ($1, $2, $3, $4, false, ${NOW}, ${NOW}, ${NOW})`,
        [id, `sub-${id}`, `${label}-${id}@test.local`, label],
    );
    return id;
}

async function seedFixture(): Promise<Fixture> {
    const requester = await insertPerson("Rina");
    const staff = await insertPerson("Staff");
    const { rows } = await client.query<{ id: string }>("SELECT id FROM categories ORDER BY sort_order LIMIT 1");
    return { requester, staff, category: rows[0]!.id };
}

/**
 * Insert one ticket. An assigned row also holds the priority and the target, as the CHECK `tickets_assignment_complete` needs.
 * `in_progress` needs the assignee too (the CHECK of the S6 status rules), so the case that asserts the order rule uses an assigned row.
 */
async function insertTicket(fixture: Fixture, row: TicketRow): Promise<void> {
    await client.query(
        `INSERT INTO tickets (requester_id, category_id, type, title, description, idempotency_key, request_hash, status, assignee_id, priority, target_at, planned_start_at, created_at, updated_at)
         VALUES ($1, $2, 'incident', 'Printer error', 'The printer does not start.', $3, $4, $5::"TicketStatus", $6, $7::"TicketPriority", $8::timestamp, $9::timestamp, ${NOW}, ${NOW})`,
        [
            fixture.requester, fixture.category, crypto.randomUUID(), HASH, row.status, row.assigned ? fixture.staff : null,
            row.assigned ? "high" : null, row.target, row.start,
        ],
    );
}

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

const CHECK_VIOLATION = "23514";

describe("tickets_planned_start_assigned", () => {
    it("refuses a planned start on a ticket with no assignee", async () => {
        const failure = await inRollback((f) => insertTicket(f, { status: "new", assigned: false, start: "2027-01-12 06:00", target: null }));

        expect(failure).toEqual({ code: CHECK_VIOLATION, constraint: "tickets_planned_start_assigned" });
    });

    it("accepts a planned start on an assigned ticket", async () => {
        const failure = await inRollback((f) => insertTicket(f, { status: "new", assigned: true, start: "2027-01-12 06:00", target: "2027-01-13 08:00" }));

        expect(failure).toBeNull();
    });

    it("accepts a null planned start with or without an assignee (BR34: older rows keep null)", async () => {
        const unassigned = await inRollback((f) => insertTicket(f, { status: "new", assigned: false, start: null, target: null }));
        const assigned = await inRollback((f) => insertTicket(f, { status: "new", assigned: true, start: null, target: "2027-01-13 08:00" }));

        expect(unassigned).toBeNull();
        expect(assigned).toBeNull();
    });
});

describe("tickets_planned_start_order", () => {
    it("refuses a new ticket whose finish is before the start", async () => {
        const failure = await inRollback((f) => insertTicket(f, { status: "new", assigned: true, start: "2027-01-12 06:00", target: "2027-01-12 05:59" }));

        expect(failure).toEqual({ code: CHECK_VIOLATION, constraint: "tickets_planned_start_order" });
    });

    it("refuses a new ticket whose finish equals the start", async () => {
        const failure = await inRollback((f) => insertTicket(f, { status: "new", assigned: true, start: "2027-01-12 06:00", target: "2027-01-12 06:00" }));

        expect(failure).toEqual({ code: CHECK_VIOLATION, constraint: "tickets_planned_start_order" });
    });

    it("accepts a new ticket whose finish is after the start", async () => {
        const failure = await inRollback((f) => insertTicket(f, { status: "new", assigned: true, start: "2027-01-12 06:00", target: "2027-01-12 06:01" }));

        expect(failure).toBeNull();
    });

    it("accepts an in_progress ticket whose finish is before the planned start (Q10)", async () => {
        const failure = await inRollback((f) => insertTicket(f, { status: "in_progress", assigned: true, start: "2027-01-12 06:00", target: "2027-01-11 06:00" }));

        expect(failure).toBeNull();
    });

    it("refuses an update that moves the finish of a new ticket to the start", async () => {
        const failure = await inRollback(async (f) => {
            await insertTicket(f, { status: "new", assigned: true, start: "2027-01-12 06:00", target: "2027-01-13 08:00" });
            await client.query(`UPDATE tickets SET target_at = planned_start_at WHERE requester_id = $1`, [f.requester]);
        });

        expect(failure).toEqual({ code: CHECK_VIOLATION, constraint: "tickets_planned_start_order" });
    });
});

describe("the ticket row after the migration", () => {
    it("holds the nullable column planned_start_at", async () => {
        const { rows } = await client.query<{ is_nullable: string; data_type: string }>(
            `SELECT is_nullable, data_type FROM information_schema.columns WHERE table_name = 'tickets' AND column_name = 'planned_start_at'`,
        );

        expect(rows).toEqual([{ is_nullable: "YES", data_type: "timestamp without time zone" }]);
    });
});
