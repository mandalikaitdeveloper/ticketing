import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Client } from "pg";
import { env } from "../../config/env.js";

// Run only this path: bun run --cwd apps/api test:migration (L120).
// Proves the hand SQL and the columns of migration ticket_waiting_automation on the real migrated tables (L021).
// Every case runs in a transaction that rolls back, so no case leaves a row.
const MIGRATION_SQL = join(import.meta.dir, "../../../prisma/migrations/20261216200000_ticket_waiting_automation/migration.sql");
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
type PgFailure = { code?: string; constraint?: string };

async function insertPerson(label: string): Promise<string> {
    const id = crypto.randomUUID();
    await client.query(
        `INSERT INTO persons (id, sub, email, name, is_system, holds_requester_key, holds_it_staff_key, holds_it_admin_key, last_login_at, created_at, updated_at)
         VALUES ($1, $2, $3, $4, false, true, false, false, ${NOW}, ${NOW}, ${NOW})`,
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

type TicketColumns = {
    status?: "new" | "in_progress" | "waiting_requester";
    priority?: "high" | "medium" | "low";
    reminder?: string | null;
    drop?: string | null;
    close?: string | null;
    dropped?: boolean;
};

/** The moments are SQL timestamp literals so a case can state the order of two values. A priority needs the assignee and a target (S5 CHECK). */
async function insertTicket(fixture: Fixture, columns: TicketColumns = {}): Promise<number> {
    const literal = (value: string | null | undefined) => (value === undefined || value === null ? "NULL" : `'${value}'::timestamp`);
    const status = columns.status ?? "waiting_requester";
    const assigned = columns.priority !== undefined;
    const { rows } = await client.query<{ number: number }>(
        `INSERT INTO tickets (requester_id, category_id, type, title, description, status, idempotency_key, request_hash, waiting_since,
                              assignee_id, priority, target_at, priority_reminder_at, next_priority_drop_at, no_response_close_at,
                              wait_priority_dropped, created_at, updated_at)
         VALUES ($1, $2, 'incident', 'Printer error', 'The printer does not start.', $3::"TicketStatus", $4, $5,
                 ${status === "waiting_requester" ? NOW : "NULL"},
                 ${assigned ? "$6" : "NULL"}, ${assigned ? `'${columns.priority}'::"TicketPriority"` : "NULL"}, ${assigned ? NOW : "NULL"},
                 ${literal(columns.reminder)}, ${literal(columns.drop)}, ${literal(columns.close)}, ${columns.dropped ?? false}, ${NOW}, ${NOW})
         RETURNING number`,
        assigned
            ? [fixture.requester, fixture.category, status, crypto.randomUUID(), HASH, fixture.staff]
            : [fixture.requester, fixture.category, status, crypto.randomUUID(), HASH],
    );
    return rows[0]!.number;
}

async function insertChange(ticket: number, type: string, actor: string | null, version = 2): Promise<void> {
    await client.query(
        `INSERT INTO ticket_changes (ticket_number, type, version, actor_id, after, created_at)
         VALUES ($1, $2::"TicketChangeType", $4, $3, '{}'::jsonb, ${NOW})`,
        [ticket, type, actor, version],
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

const check = (constraint: string): PgFailure => ({ code: "23514", constraint });
const REMINDER = "2027-01-15 03:00:00";
const DROP = "2027-01-18 03:00:00";
const SCHEDULE = { priority: "high", reminder: REMINDER, drop: DROP, close: DROP } as const;

describe("ticket waiting automation migration (ticket_waiting_automation)", () => {
    it("adds the three nullable moments and the not null flag with the default false", async () => {
        const columns = await client.query<{ column_name: string; is_nullable: string; column_default: string | null }>(
            `SELECT column_name, is_nullable, column_default FROM information_schema.columns
             WHERE table_name = 'tickets'
               AND column_name IN ('priority_reminder_at', 'next_priority_drop_at', 'no_response_close_at', 'wait_priority_dropped')
             ORDER BY column_name`,
        );
        expect(columns.rows.map((row) => [row.column_name, row.is_nullable])).toEqual([
            ["next_priority_drop_at", "YES"],
            ["no_response_close_at", "YES"],
            ["priority_reminder_at", "YES"],
            ["wait_priority_dropped", "NO"],
        ]);
        expect(columns.rows.find((row) => row.column_name === "wait_priority_dropped")?.column_default).toBe("false");
    });

    it("makes ticket_changes.actor_id nullable", async () => {
        const { rows } = await client.query<{ is_nullable: string }>(
            "SELECT is_nullable FROM information_schema.columns WHERE table_name = 'ticket_changes' AND column_name = 'actor_id'",
        );
        expect(rows).toEqual([{ is_nullable: "YES" }]);
    });

    it("has the five new enum values and the two indexes", async () => {
        const labels = async (type: string) =>
            (await client.query<{ enumlabel: string }>("SELECT e.enumlabel FROM pg_enum e JOIN pg_type t ON t.oid = e.enumtypid WHERE t.typname = $1", [type])).rows.map((row) => row.enumlabel);
        const changeTypes = await labels("TicketChangeType");
        for (const value of ["priority_dropped", "closed_no_response"]) expect(changeTypes).toContain(value);
        const notificationTypes = await labels("NotificationType");
        for (const value of ["priority_reminder", "priority_dropped", "ticket_closed_no_response"]) expect(notificationTypes).toContain(value);
        const indexes = await client.query<{ indexname: string }>(
            "SELECT indexname FROM pg_indexes WHERE tablename = 'tickets' AND indexname IN ('tickets_status_next_priority_drop_at_idx', 'tickets_status_priority_reminder_at_idx') ORDER BY indexname",
        );
        expect(indexes.rows.map((row) => row.indexname)).toEqual(["tickets_status_next_priority_drop_at_idx", "tickets_status_priority_reminder_at_idx"]);
    });

    it("touches no existing row: the migration holds no INSERT, UPDATE, or DELETE, and no DROP except `DROP NOT NULL`", () => {
        const sql = readFileSync(MIGRATION_SQL, "utf8").split("\n").filter((line) => !line.trimStart().startsWith("--")).join("\n");
        expect(sql).not.toMatch(/\b(INSERT|UPDATE|DELETE)\b/i);
        expect(sql.replace(/DROP NOT NULL/gi, "")).not.toMatch(/\bDROP\b/i);
    });

    describe("tickets_wait_schedule_status", () => {
        it("accepts the moments and the flag on `waiting_requester`", async () => {
            expect(await inRollback((fixture) => insertTicket(fixture, { ...SCHEDULE, dropped: true }))).toBeNull();
        });
        it.each([
            ["a moment", { ...SCHEDULE }],
            ["only the close moment", { close: DROP }],
            ["the flag", { dropped: true }],
        ] as [string, TicketColumns][])("refuses %s on an `in_progress` row", async (_label, columns) => {
            expect(await inRollback((fixture) => insertTicket(fixture, { ...columns, status: "in_progress" }))).toEqual(check("tickets_wait_schedule_status"));
        });
    });

    describe("tickets_drop_pair", () => {
        it.each([
            ["the reminder alone", { priority: "high", reminder: REMINDER } as TicketColumns],
            ["the drop alone", { priority: "high", drop: DROP } as TicketColumns],
        ])("refuses %s", async (_label, columns) => {
            expect(await inRollback((fixture) => insertTicket(fixture, columns))).toEqual(check("tickets_drop_pair"));
        });
        it("accepts both moments and neither", async () => {
            expect(await inRollback((fixture) => insertTicket(fixture, SCHEDULE))).toBeNull();
            expect(await inRollback((fixture) => insertTicket(fixture, { close: DROP }))).toBeNull();
        });
    });

    describe("tickets_reminder_before_drop", () => {
        it("refuses a reminder at the drop moment and after it", async () => {
            expect(await inRollback((fixture) => insertTicket(fixture, { priority: "high", reminder: DROP, drop: DROP }))).toEqual(check("tickets_reminder_before_drop"));
            expect(await inRollback((fixture) => insertTicket(fixture, { priority: "high", reminder: "2027-01-19 03:00:00", drop: DROP }))).toEqual(check("tickets_reminder_before_drop"));
        });
    });

    describe("tickets_drop_priority", () => {
        it("refuses a drop moment with the priority `low`", async () => {
            expect(await inRollback((fixture) => insertTicket(fixture, { ...SCHEDULE, priority: "low" }))).toEqual(check("tickets_drop_priority"));
        });
        it("accepts the priority `low` with the close moment only, and `medium` with the pair", async () => {
            expect(await inRollback((fixture) => insertTicket(fixture, { priority: "low", close: DROP }))).toBeNull();
            expect(await inRollback((fixture) => insertTicket(fixture, { ...SCHEDULE, priority: "medium" }))).toBeNull();
        });
    });

    describe("ticket_changes_system_actor", () => {
        it("refuses a null actor on `closed`", async () => {
            const failure = await inRollback(async (fixture) => insertChange(await insertTicket(fixture, { status: "in_progress" }), "closed", null));
            expect(failure).toEqual(check("ticket_changes_system_actor"));
        });
        it("refuses an actor on `priority_dropped`", async () => {
            const failure = await inRollback(async (fixture) => insertChange(await insertTicket(fixture), "priority_dropped", fixture.staff));
            expect(failure).toEqual(check("ticket_changes_system_actor"));
        });
        it("accepts a null actor on `priority_dropped` and an actor on `closed_no_response`", async () => {
            const failure = await inRollback(async (fixture) => {
                const ticket = await insertTicket(fixture);
                await insertChange(ticket, "priority_dropped", null);
                await insertChange(ticket, "closed_no_response", fixture.staff, 3);
            });
            expect(failure).toBeNull();
        });
    });
});
