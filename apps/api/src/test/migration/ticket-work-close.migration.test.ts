import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Client } from "pg";
import { env } from "../../config/env.js";

// Run only this path: bun run --cwd apps/api test:migration (L120).
// Proves the hand SQL and the columns of migration ticket_work_close on the real migrated tables (L021).
// Every case runs in a transaction that rolls back, so no case leaves a row.
const MIGRATION_SQL = join(import.meta.dir, "../../../prisma/migrations/20261216170000_ticket_work_close/migration.sql");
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
    status?: "new" | "in_progress" | "waiting_requester" | "resolved" | "closed" | "rejected" | "cancelled";
    waiting?: string | null;
    resolved?: string | null;
    closeAllowed?: string | null;
};

/** The times are SQL timestamp literals so a case can state the order of two values. */
async function insertTicket(fixture: Fixture, columns: TicketColumns = {}): Promise<number> {
    const literal = (value: string | null | undefined) => (value === undefined || value === null ? "NULL" : `'${value}'::timestamp`);
    const { rows } = await client.query<{ number: number }>(
        `INSERT INTO tickets (requester_id, category_id, type, title, description, status, idempotency_key, request_hash,
                              waiting_since, resolved_at, close_allowed_at, created_at, updated_at)
         VALUES ($1, $2, 'incident', 'Printer error', 'The printer does not start.', $3::"TicketStatus", $4, $5,
                 ${literal(columns.waiting)}, ${literal(columns.resolved)}, ${literal(columns.closeAllowed)}, ${NOW}, ${NOW})
         RETURNING number`,
        [fixture.requester, fixture.category, columns.status ?? "new", crypto.randomUUID(), HASH],
    );
    return rows[0]!.number;
}

type ReplyColumns = {
    kind?: "reply" | "question" | "solution" | "explanation";
    role: "requester" | "it_staff" | "it_admin";
    deleted?: boolean;
    version?: number;
};

async function insertReply(fixture: Fixture, ticket: number, columns: ReplyColumns): Promise<void> {
    const deleted = columns.deleted ?? false;
    const kindSql = columns.kind === undefined ? "" : ", kind";
    const kindValue = columns.kind === undefined ? "" : `, '${columns.kind}'::"TicketReplyKind"`;
    await client.query(
        `INSERT INTO ticket_replies (id, ticket_number, sender_id, sender_role, body, version, idempotency_key, request_hash, deleted_at${kindSql})
         VALUES ($1, $2, $3, $4::"TicketSenderRole", $5, $6, $7, $8, ${deleted ? NOW : "NULL"}${kindValue})`,
        [
            crypto.randomUUID(), ticket, columns.role === "requester" ? fixture.requester : fixture.staff, columns.role,
            deleted ? null : "Teks", columns.version ?? 2, crypto.randomUUID(), HASH,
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

const check = (constraint: string): PgFailure => ({ code: "23514", constraint });
const EARLY = "2027-01-12 03:00:00";
const LATE = "2027-01-19 03:00:00";

describe("ticket work close migration (ticket_work_close)", () => {
    it("adds the four nullable columns of tickets and the column ticket_replies.kind with the default `reply`", async () => {
        const columns = await client.query<{ table_name: string; column_name: string; is_nullable: string; column_default: string | null }>(
            `SELECT table_name, column_name, is_nullable, column_default FROM information_schema.columns
             WHERE (table_name = 'tickets' AND column_name IN ('waiting_since', 'resolved_at', 'close_allowed_at', 'first_responded_at'))
                OR (table_name = 'ticket_replies' AND column_name = 'kind')
             ORDER BY table_name, column_name`,
        );
        expect(columns.rows.map((row) => [row.table_name, row.column_name, row.is_nullable])).toEqual([
            ["ticket_replies", "kind", "NO"],
            ["tickets", "close_allowed_at", "YES"],
            ["tickets", "first_responded_at", "YES"],
            ["tickets", "resolved_at", "YES"],
            ["tickets", "waiting_since", "YES"],
        ]);
        expect(columns.rows.find((row) => row.column_name === "kind")?.column_default).toContain("'reply'");
    });

    it("has the six new TicketChangeType values and the four TicketReplyKind values", async () => {
        const labels = async (type: string) =>
            (await client.query<{ enumlabel: string }>("SELECT e.enumlabel FROM pg_enum e JOIN pg_type t ON t.oid = e.enumtypid WHERE t.typname = $1", [type])).rows.map((row) => row.enumlabel);
        const changeTypes = await labels("TicketChangeType");
        for (const value of ["started", "info_requested", "answered", "resolved", "reopened", "closed"]) expect(changeTypes).toContain(value);
        expect((await labels("TicketReplyKind")).sort()).toEqual(["explanation", "question", "reply", "solution"]);
    });

    it("writes no row: the migration holds no INSERT, UPDATE, or DELETE statement", () => {
        const sql = readFileSync(MIGRATION_SQL, "utf8").split("\n").filter((line) => !line.trimStart().startsWith("--")).join("\n");
        expect(sql).not.toMatch(/\b(INSERT|UPDATE|DELETE)\b/i);
        expect(sql).not.toMatch(/\bDROP\b/i);
    });

    describe("tickets_waiting_since_status", () => {
        it("accepts `waiting_requester` with `waiting_since`", async () => {
            expect(await inRollback((fixture) => insertTicket(fixture, { status: "waiting_requester", waiting: EARLY }))).toBeNull();
        });
        it("refuses `waiting_requester` without `waiting_since`", async () => {
            expect(await inRollback((fixture) => insertTicket(fixture, { status: "waiting_requester" }))).toEqual(check("tickets_waiting_since_status"));
        });
        it("refuses `in_progress` with `waiting_since`", async () => {
            expect(await inRollback((fixture) => insertTicket(fixture, { status: "in_progress", waiting: EARLY }))).toEqual(check("tickets_waiting_since_status"));
        });
    });

    describe("tickets_resolved_pair", () => {
        it.each([
            ["resolved_at without close_allowed_at", { status: "closed", resolved: EARLY } as TicketColumns],
            ["close_allowed_at without resolved_at", { status: "closed", closeAllowed: LATE } as TicketColumns],
        ])("refuses %s", async (_label, columns) => {
            expect(await inRollback((fixture) => insertTicket(fixture, columns))).toEqual(check("tickets_resolved_pair"));
        });
    });

    describe("tickets_resolved_status", () => {
        it("refuses `resolved` without `resolved_at`", async () => {
            expect(await inRollback((fixture) => insertTicket(fixture, { status: "resolved" }))).toEqual(check("tickets_resolved_status"));
        });
        it.each(["in_progress", "new", "rejected", "cancelled"] as const)("refuses `%s` with `resolved_at`", async (status) => {
            expect(await inRollback((fixture) => insertTicket(fixture, { status, resolved: EARLY, closeAllowed: LATE }))).toEqual(check("tickets_resolved_status"));
        });
        it("accepts `resolved` with the pair", async () => {
            expect(await inRollback((fixture) => insertTicket(fixture, { status: "resolved", resolved: EARLY, closeAllowed: LATE }))).toBeNull();
        });
        it("accepts `closed` with the pair and without it", async () => {
            expect(await inRollback((fixture) => insertTicket(fixture, { status: "closed", resolved: EARLY, closeAllowed: LATE }))).toBeNull();
            expect(await inRollback((fixture) => insertTicket(fixture, { status: "closed" }))).toBeNull();
        });
    });

    describe("tickets_close_after_resolve", () => {
        it("refuses `close_allowed_at` before `resolved_at`", async () => {
            expect(await inRollback((fixture) => insertTicket(fixture, { status: "resolved", resolved: LATE, closeAllowed: EARLY }))).toEqual(check("tickets_close_after_resolve"));
        });
        it("refuses `close_allowed_at` equal to `resolved_at`", async () => {
            expect(await inRollback((fixture) => insertTicket(fixture, { status: "resolved", resolved: EARLY, closeAllowed: EARLY }))).toEqual(check("tickets_close_after_resolve"));
        });
    });

    describe("ticket_replies_kind_sender", () => {
        it.each(["question", "solution"] as const)("refuses a `%s` by a Requester", async (kind) => {
            const failure = await inRollback(async (fixture) => insertReply(fixture, await insertTicket(fixture), { kind, role: "requester" }));
            expect(failure).toEqual(check("ticket_replies_kind_sender"));
        });
        it.each(["it_staff", "it_admin"] as const)("refuses an `explanation` by %s", async (role) => {
            const failure = await inRollback(async (fixture) => insertReply(fixture, await insertTicket(fixture), { kind: "explanation", role }));
            expect(failure).toEqual(check("ticket_replies_kind_sender"));
        });
        it("accepts a question and a solution by IT, and an explanation by a Requester", async () => {
            const failure = await inRollback(async (fixture) => {
                const ticket = await insertTicket(fixture);
                await insertReply(fixture, ticket, { kind: "question", role: "it_staff", version: 2 });
                await insertReply(fixture, ticket, { kind: "solution", role: "it_admin", version: 3 });
                await insertReply(fixture, ticket, { kind: "explanation", role: "requester", version: 4 });
            });
            expect(failure).toBeNull();
        });
    });

    describe("ticket_replies_delete_scope", () => {
        it("refuses a deleted `solution`", async () => {
            const failure = await inRollback(async (fixture) => insertReply(fixture, await insertTicket(fixture), { kind: "solution", role: "it_staff", deleted: true }));
            expect(failure).toEqual(check("ticket_replies_delete_scope"));
        });
        it("refuses a deleted IT `reply`", async () => {
            const failure = await inRollback(async (fixture) => insertReply(fixture, await insertTicket(fixture), { kind: "reply", role: "it_staff", deleted: true }));
            expect(failure).toEqual(check("ticket_replies_delete_scope"));
        });
        it("accepts a deleted Requester `reply`", async () => {
            expect(await inRollback(async (fixture) => insertReply(fixture, await insertTicket(fixture), { kind: "reply", role: "requester", deleted: true }))).toBeNull();
        });
    });

    it("gives the kind `reply` to a row that names no kind (an S3 row)", async () => {
        let stored: string | undefined;
        const failure = await inRollback(async (fixture) => {
            const ticket = await insertTicket(fixture);
            await insertReply(fixture, ticket, { role: "requester" });
            stored = (await client.query<{ kind: string }>("SELECT kind FROM ticket_replies WHERE ticket_number = $1", [ticket])).rows[0]?.kind;
        });
        expect(failure).toBeNull();
        expect(stored).toBe("reply");
    });
});
