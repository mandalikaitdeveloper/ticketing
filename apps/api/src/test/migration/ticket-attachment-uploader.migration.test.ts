import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Client } from "pg";
import { env } from "../../config/env.js";

// Run only this path: bun run --cwd apps/api test:migration (L120).
// Proves migration ticket_attachment_uploader (reply BR31, AC68) on the real migrated tables (L021).
// Every case runs in a transaction that rolls back, so no case leaves a row.
const MIGRATION_SQL = join(import.meta.dir, "../../../prisma/migrations/20261217055316_ticket_attachment_uploader/migration.sql");
const client = new Client({ connectionString: env.DATABASE_URL });

beforeAll(async () => {
    await client.connect();
});
afterAll(async () => {
    await client.end();
});

const NOW = "NOW() AT TIME ZONE 'UTC'";
const HASH = "a".repeat(64);

/** The two backfill statements and the guard of the migration, in file order. The case runs them on rows it made without an uploader. */
function backfillStatements(): string[] {
    const sql = readFileSync(MIGRATION_SQL, "utf8");
    const updates = sql.match(/UPDATE "ticket_attachments"[\s\S]*?;/g) ?? [];
    const guard = sql.match(/DO \$\$[\s\S]*?END \$\$;/g) ?? [];
    return [...updates, ...guard];
}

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

async function insertReply(ticket: number, sender: string): Promise<string> {
    const { rows } = await client.query<{ id: string }>(
        `INSERT INTO ticket_replies (id, ticket_number, sender_id, sender_role, body, version, idempotency_key, request_hash, created_at)
         VALUES ($1, $2, $3, 'it_staff', 'Sudah dicek.', 2, $4, $5, ${NOW}) RETURNING id`,
        [crypto.randomUUID(), ticket, sender, crypto.randomUUID(), HASH],
    );
    return rows[0]!.id;
}

/** A file row with no uploader. The case drops NOT NULL first, inside its rolled-back transaction. */
async function insertFileWithoutUploader(ticket: number, reply: string | null, position: number): Promise<string> {
    const { rows } = await client.query<{ id: string }>(
        `INSERT INTO ticket_attachments (id, ticket_number, reply_id, position, object_key, kind, original_name, size_bytes, created_at)
         VALUES ($1, $2, $3, $4, $5, 'png', 'foto.png', 1024, ${NOW}) RETURNING id`,
        [crypto.randomUUID(), ticket, reply, position, `ticket-attachments/${crypto.randomUUID()}.png`],
    );
    return rows[0]!.id;
}

async function inRollback<T>(body: () => Promise<T>): Promise<T> {
    await client.query("BEGIN");
    try {
        return await body();
    } finally {
        await client.query("ROLLBACK");
    }
}

describe("ticket status and updated_at index (ticket_status_updated_index)", () => {
    it("has the index (status, updated_at) on tickets, measured for the Admin list (rev01-followups T8)", async () => {
        const { rows } = await client.query<{ indexdef: string }>(
            "SELECT indexdef FROM pg_indexes WHERE tablename = 'tickets' AND indexname = 'tickets_status_updated_at_idx'",
        );
        expect(rows).toHaveLength(1);
        expect(rows[0]!.indexdef).toContain("(status, updated_at)");
    });
});

describe("ticket attachment uploader migration (ticket_attachment_uploader)", () => {
    it("requires uploader_id, with a RESTRICT foreign key to persons and an index", async () => {
        const { rows: columns } = await client.query<{ is_nullable: string }>(
            "SELECT is_nullable FROM information_schema.columns WHERE table_name = 'ticket_attachments' AND column_name = 'uploader_id'",
        );
        expect(columns).toEqual([{ is_nullable: "NO" }]);

        const { rows: keys } = await client.query<{ confdeltype: string; target: string }>(
            `SELECT c.confdeltype, c.confrelid::regclass::text AS target FROM pg_constraint c
             WHERE c.conname = 'ticket_attachments_uploader_id_fkey'`,
        );
        expect(keys).toEqual([{ confdeltype: "r", target: "persons" }]);

        const { rows: indexes } = await client.query<{ indexdef: string }>(
            "SELECT indexdef FROM pg_indexes WHERE tablename = 'ticket_attachments' AND indexname = 'ticket_attachments_uploader_id_idx'",
        );
        expect(indexes).toHaveLength(1);
        expect(indexes[0]!.indexdef).toContain("(uploader_id)");
    });

    it("backfills a create file with the requester and a reply file with the sender (AC68)", async () => {
        const result = await inRollback(async () => {
            await client.query('ALTER TABLE "ticket_attachments" ALTER COLUMN "uploader_id" DROP NOT NULL');
            const rina = await insertPerson("Rina");
            const staff = await insertPerson("Staff");
            const ticket = await insertTicket(rina);
            const reply = await insertReply(ticket, staff);
            const createFile = await insertFileWithoutUploader(ticket, null, 1);
            const replyFile = await insertFileWithoutUploader(ticket, reply, 1);

            for (const statement of backfillStatements()) await client.query(statement);

            const { rows } = await client.query<{ id: string; uploader_id: string | null }>(
                "SELECT id, uploader_id FROM ticket_attachments WHERE id = ANY($1::text[])",
                [[createFile, replyFile]],
            );
            const byId = new Map(rows.map((row) => [row.id, row.uploader_id]));
            const { rows: missing } = await client.query<{ count: string }>("SELECT count(*) FROM ticket_attachments WHERE uploader_id IS NULL");
            return { create: byId.get(createFile), reply: byId.get(replyFile), rina, staff, missing: Number(missing[0]!.count) };
        });

        expect(result.create).toBe(result.rina);
        expect(result.reply).toBe(result.staff);
        expect(result.missing).toBe(0);
    });

    it("stops with the count when a row keeps no uploader", async () => {
        const failure = await inRollback(async () => {
            await client.query('ALTER TABLE "ticket_attachments" ALTER COLUMN "uploader_id" DROP NOT NULL');
            const rina = await insertPerson("Rina");
            const ticket = await insertTicket(rina);
            await insertFileWithoutUploader(ticket, null, 1);
            await client.query('UPDATE "ticket_attachments" SET "uploader_id" = NULL');
            const guard = backfillStatements().find((statement) => statement.startsWith("DO $$"));
            if (guard === undefined) throw new Error("guard statement missing from the migration");
            try {
                await client.query(guard);
                return null;
            } catch (error) {
                return (error as Error).message;
            }
        });

        expect(failure).toMatch(/row\(s\) have no uploader after the backfill/);
    });
});
