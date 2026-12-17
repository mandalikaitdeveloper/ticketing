import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Client } from "pg";
import { env } from "../../config/env.js";

// Run only this path: bun run --cwd apps/api test:migration (L120).
// Proves migration notification_drop_priority (notification BR23, AC41) on the real migrated tables (L021).
// Every case runs in a transaction that rolls back, so no case leaves a row.
const MIGRATION_SQL = join(import.meta.dir, "../../../prisma/migrations/20261217064643_notification_drop_priority/migration.sql");
const client = new Client({ connectionString: env.DATABASE_URL });

beforeAll(async () => {
    await client.connect();
});
afterAll(async () => {
    await client.end();
});

const NOW = "NOW() AT TIME ZONE 'UTC'";
const HASH = "a".repeat(64);

const backfillStatement = (): string => readFileSync(MIGRATION_SQL, "utf8").match(/UPDATE "notifications"[\s\S]*?;/)![0];

async function insertPerson(label: string): Promise<string> {
    const id = crypto.randomUUID();
    await client.query(
        `INSERT INTO persons (id, sub, email, name, is_system, holds_requester_key, holds_it_staff_key, holds_it_admin_key, last_login_at, created_at, updated_at)
         VALUES ($1, $2, $3, $4, false, true, false, false, ${NOW}, ${NOW}, ${NOW})`,
        [id, `sub-${id}`, `${label}-${id}@test.local`, label],
    );
    return id;
}

async function insertTicket(requester: string): Promise<number> {
    const { rows: categories } = await client.query<{ id: string }>("SELECT id FROM categories ORDER BY sort_order LIMIT 1");
    const { rows } = await client.query<{ number: number }>(
        `INSERT INTO tickets (requester_id, category_id, type, title, description, version, idempotency_key, request_hash, created_at, updated_at)
         VALUES ($1, $2, 'incident', 'Printer error', 'The printer does not start.', 1, $3, $4, ${NOW}, ${NOW}) RETURNING number`,
        [requester, categories[0]!.id, crypto.randomUUID(), HASH],
    );
    return rows[0]!.number;
}

const insertDropHistory = (ticket: number, version: number, priority: string) =>
    client.query(
        `INSERT INTO ticket_changes (ticket_number, type, version, actor_id, "before", "after", created_at)
         VALUES ($1, 'priority_dropped', $2, NULL, '{}'::jsonb, $3::jsonb, ${NOW})`,
        [ticket, version, JSON.stringify({ priority })],
    );

const insertNotice = (recipient: string, ticket: number, type: string, key: string, priority: string | null = null) =>
    client.query(
        `INSERT INTO notifications (recipient_id, ticket_number, type, audience, dedupe_key, "priority", created_at)
         VALUES ($1, $2, $3::"NotificationType", 'requester', $4, $5::"TicketPriority", ${NOW}) RETURNING id`,
        [recipient, ticket, type, key, priority],
    );

async function inRollback<T>(body: () => Promise<T>): Promise<T> {
    await client.query("BEGIN");
    try {
        return await body();
    } finally {
        await client.query("ROLLBACK");
    }
}

describe("notifications.priority (notification_drop_priority)", () => {
    it("backfills a drop notice from the history row of the same version, and leaves a notice with no history row at NULL", async () => {
        await inRollback(async () => {
            const person = await insertPerson("rina");
            const ticket = await insertTicket(person);
            await insertDropHistory(ticket, 3, "medium");
            await insertDropHistory(ticket, 5, "low");
            const withHistory = await insertNotice(person, ticket, "priority_dropped", `priority_dropped:${ticket}:v3`);
            const second = await insertNotice(person, ticket, "priority_dropped", `priority_dropped:${ticket}:v5`);
            const orphan = await insertNotice(person, ticket, "priority_dropped", `priority_dropped:${ticket}:v9`);
            const oddKey = await insertNotice(person, ticket, "priority_dropped", `legacy-key-${ticket}`);
            const other = await insertNotice(person, ticket, "ticket_created", `ticket_created:${ticket}:v1`);

            await client.query(backfillStatement());

            const { rows } = await client.query<{ id: number; priority: string | null }>(
                `SELECT id, "priority"::text AS priority FROM notifications WHERE id = ANY($1::int[])`,
                [[withHistory, second, orphan, oddKey, other].map((result) => result.rows[0].id)],
            );
            const byId = new Map(rows.map((row) => [row.id, row.priority]));
            expect(byId.get(withHistory.rows[0].id)).toBe("medium");
            expect(byId.get(second.rows[0].id)).toBe("low");
            expect(byId.get(orphan.rows[0].id)).toBeNull();
            expect(byId.get(oddKey.rows[0].id)).toBeNull();
            expect(byId.get(other.rows[0].id)).toBeNull();
        });
    });

    it("the CHECK accepts a level on a priority_dropped notice and NULL on any notice", async () => {
        await inRollback(async () => {
            const person = await insertPerson("dani");
            const ticket = await insertTicket(person);
            await insertNotice(person, ticket, "priority_dropped", `priority_dropped:${ticket}:v2`, "medium");
            await insertNotice(person, ticket, "priority_dropped", `priority_dropped:${ticket}:v4`, null);
            await insertNotice(person, ticket, "ticket_created", `ticket_created:${ticket}:v1`, null);
        });
    });

    it("the CHECK refuses a level on another type", async () => {
        await inRollback(async () => {
            const person = await insertPerson("budi");
            const ticket = await insertTicket(person);
            await expect(insertNotice(person, ticket, "ticket_created", `ticket_created:${ticket}:v1`, "high")).rejects.toThrow(/notifications_priority_by_type/);
        });
    });
});
