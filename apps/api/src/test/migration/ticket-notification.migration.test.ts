import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { Client } from "pg";
import { env } from "../../config/env.js";
import { resetDatabase } from "../setup.js";

// Run only this path: bun run --cwd apps/api test:migration (L120).
// Proves the constraints, keys, indexes, and enums of migration ticket_notification on the real migrated tables (L021).
// Every case runs in a transaction that rolls back, so no case leaves a row. Only the resetDatabase case commits rows.
const client = new Client({ connectionString: env.DATABASE_URL });

beforeAll(async () => {
    await client.connect();
});
afterAll(async () => {
    await client.end();
});

const NOW = "NOW() AT TIME ZONE 'UTC'";
const HASH = "a".repeat(64);

type Fixture = { rina: string; staff: string; other: string; ticket: number };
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
    const rina = await insertPerson("Rina");
    const staff = await insertPerson("Staff");
    const other = await insertPerson("Other");
    const { rows: categories } = await client.query<{ id: string }>("SELECT id FROM categories ORDER BY sort_order LIMIT 1");
    const { rows } = await client.query<{ number: number }>(
        `INSERT INTO tickets (requester_id, category_id, type, title, description, status, idempotency_key, request_hash, created_at, updated_at)
         VALUES ($1, $2, 'incident', 'Printer error', 'The printer does not start.', 'new', $3, $4, ${NOW}, ${NOW})
         RETURNING number`,
        [rina, categories[0]!.id, crypto.randomUUID(), HASH],
    );
    return { rina, staff, other, ticket: rows[0]!.number };
}

type NotificationColumns = {
    recipient: string;
    type?: string;
    staff?: string | null;
    key?: string;
    seen?: boolean;
    read?: boolean;
};

async function insertNotification(fixture: Fixture, columns: NotificationColumns): Promise<void> {
    const staff = columns.staff === undefined ? null : columns.staff;
    await client.query(
        `INSERT INTO notifications (recipient_id, ticket_number, type, audience, staff_id, dedupe_key, seen_at, read_at)
         VALUES ($1, $2, $3::"NotificationType", 'requester', $4, $5, ${columns.seen ? NOW : "NULL"}, ${columns.read ? NOW : "NULL"})`,
        [columns.recipient, fixture.ticket, columns.type ?? "work_started", staff, columns.key ?? "work_started:1:v2"],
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
const unique = (constraint: string): PgFailure => ({ code: "23505", constraint });

const labels = async (type: string): Promise<string[]> =>
    (await client.query<{ enumlabel: string }>(
        "SELECT e.enumlabel FROM pg_enum e JOIN pg_type t ON t.oid = e.enumtypid WHERE t.typname = $1 ORDER BY e.enumsortorder",
        [type],
    )).rows.map((row) => row.enumlabel);

describe("ticket notification migration (ticket_notification)", () => {
    describe("notifications_recipient_id_dedupe_key_key", () => {
        it("refuses a second row with the same recipient and the same key (BR3, BR7)", async () => {
            const failure = await inRollback(async (fixture) => {
                await insertNotification(fixture, { recipient: fixture.rina });
                await insertNotification(fixture, { recipient: fixture.rina });
            });
            expect(failure).toEqual(unique("notifications_recipient_id_dedupe_key_key"));
        });
        it("accepts the same key for another recipient", async () => {
            expect(await inRollback(async (fixture) => {
                await insertNotification(fixture, { recipient: fixture.rina });
                await insertNotification(fixture, { recipient: fixture.other });
            })).toBeNull();
        });
    });

    describe("notifications_staff_by_type", () => {
        it.each(["ticket_assigned", "ticket_reassigned"])("refuses `%s` without `staff_id`", async (type) => {
            expect(await inRollback((fixture) => insertNotification(fixture, { recipient: fixture.rina, type }))).toEqual(check("notifications_staff_by_type"));
        });
        it("refuses `ticket_created` with `staff_id`", async () => {
            expect(await inRollback((fixture) => insertNotification(fixture, { recipient: fixture.rina, type: "ticket_created", staff: fixture.staff }))).toEqual(
                check("notifications_staff_by_type"),
            );
        });
        it("accepts `ticket_assigned` with `staff_id` and `ticket_created` without it", async () => {
            expect(await inRollback(async (fixture) => {
                await insertNotification(fixture, { recipient: fixture.rina, type: "ticket_assigned", staff: fixture.staff, key: "ticket_assigned:1:v2" });
                await insertNotification(fixture, { recipient: fixture.rina, type: "ticket_created", key: "ticket_created:1:v1" });
            })).toBeNull();
        });
    });

    describe("notifications_read_after_seen", () => {
        it("refuses `read_at` set with `seen_at` null", async () => {
            expect(await inRollback((fixture) => insertNotification(fixture, { recipient: fixture.rina, read: true }))).toEqual(check("notifications_read_after_seen"));
        });
        it("accepts `read_at` with `seen_at`, and a row with neither", async () => {
            expect(await inRollback(async (fixture) => {
                await insertNotification(fixture, { recipient: fixture.rina, seen: true, read: true, key: "a:1:v1" });
                await insertNotification(fixture, { recipient: fixture.rina, key: "b:1:v1" });
            })).toBeNull();
        });
    });

    it("has three foreign keys on notifications, each RESTRICT (the rule is read from pg_constraint: Postgres 16 raises 23001, not 23503)", async () => {
        const { rows } = await client.query<{ conname: string; confdeltype: string; target: string }>(
            `SELECT c.conname, c.confdeltype, c.confrelid::regclass::text AS target FROM pg_constraint c
             WHERE c.contype = 'f' AND c.conrelid = 'notifications'::regclass ORDER BY c.conname`,
        );
        expect(rows.map((row) => [row.conname, row.confdeltype, row.target])).toEqual([
            ["notifications_recipient_id_fkey", "r", "persons"],
            ["notifications_staff_id_fkey", "r", "persons"],
            ["notifications_ticket_number_fkey", "r", "tickets"],
        ]);
    });

    it("has the five indexes of notifications, the unique index, and the index tickets (status, target_at)", async () => {
        const { rows } = await client.query<{ indexname: string }>(
            "SELECT indexname FROM pg_indexes WHERE tablename IN ('notifications', 'tickets') AND (tablename = 'notifications' OR indexname = 'tickets_status_target_at_idx') ORDER BY indexname",
        );
        expect(rows.map((row) => row.indexname)).toEqual([
            "notifications_created_at_idx",
            "notifications_pkey",
            "notifications_recipient_id_dedupe_key_key",
            "notifications_recipient_id_id_idx",
            "notifications_recipient_id_seen_at_idx",
            "notifications_staff_id_idx",
            "notifications_ticket_number_idx",
            "tickets_status_target_at_idx",
        ]);
    });

    it("holds the 13 values of S9 first in the enum order, then the values of later slices, and the 4 audiences", async () => {
        const types = await labels("NotificationType");
        expect(types.slice(0, 13)).toEqual([
            "ticket_created", "ticket_cancelled", "ticket_rejected", "ticket_assigned", "ticket_reassigned", "work_started", "info_requested",
            "requester_replied", "it_replied", "target_missed", "ticket_resolved", "ticket_reopened", "ticket_closed",
        ]);
        expect(await labels("NotificationAudience")).toEqual(["requester", "assignee", "previous_assignee", "it_admin"]);
    });

    it("is cleared by resetDatabase() before tickets and persons (L144)", async () => {
        await resetDatabase();
        const fixture = await seedFixture();
        await insertNotification(fixture, { recipient: fixture.rina });
        expect(Number((await client.query("SELECT count(*) AS n FROM notifications")).rows[0].n)).toBe(1);
        await resetDatabase();
        expect(Number((await client.query("SELECT count(*) AS n FROM notifications")).rows[0].n)).toBe(0);
    });
});
