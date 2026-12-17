import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Client } from "pg";
import { env } from "../../config/env.js";

// Run only this path: bun test --serial src/test/migration/ticket-reply.migration.test.ts
// Proves the hand SQL and the keys of migration ticket_reply_attachment on the real migrated tables (L021).
// Every case runs in a transaction that rolls back, so no case leaves a row.
const MIGRATIONS = join(import.meta.dir, "../../../prisma/migrations");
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

async function insertTicket(fixture: Fixture): Promise<number> {
    const { rows } = await client.query<{ number: number }>(
        `INSERT INTO tickets (requester_id, category_id, type, title, description, version, idempotency_key, request_hash, created_at, updated_at)
         VALUES ($1, $2, 'incident', 'Printer error', 'The printer does not start.', 1, $3, $4, ${NOW}, ${NOW}) RETURNING number`,
        [fixture.person, fixture.category, crypto.randomUUID(), HASH],
    );
    return rows[0]!.number;
}

type ReplyValues = { version?: number; body?: string | null; deleted?: boolean; hash?: string; key?: string };

/** One reply. The default is a live reply with version 2. A field of `values` overrides the valid default. */
async function insertReply(fixture: Fixture, ticket: number, values: ReplyValues = {}): Promise<string> {
    const body = "body" in values ? values.body : "Hello";
    const deleted = values.deleted ?? false;
    const { rows } = await client.query<{ id: string }>(
        `INSERT INTO ticket_replies (id, ticket_number, sender_id, sender_role, body, version, idempotency_key, request_hash, created_at, deleted_at)
         VALUES ($1, $2, $3, 'requester', $4, $5, $6, $7, ${NOW}, ${deleted ? NOW : "NULL"}) RETURNING id`,
        [crypto.randomUUID(), ticket, fixture.person, body, values.version ?? 2, values.key ?? crypto.randomUUID(), values.hash ?? HASH],
    );
    return rows[0]!.id;
}

type AttachmentValues = {
    reply?: string | null; position?: number; size?: number; name?: string | null; deleted?: boolean; key?: string;
};

/** One file. The default is a live png of the create request (`reply` null) at position 1. */
async function insertAttachment(ticket: number, values: AttachmentValues = {}): Promise<string> {
    const name = "name" in values ? values.name : "foto.png";
    const deleted = values.deleted ?? false;
    const { rows } = await client.query<{ id: string }>(
        `INSERT INTO ticket_attachments (id, ticket_number, reply_id, position, object_key, kind, original_name, size_bytes, uploader_id, created_at, deleted_at)
         VALUES ($1, $2, $3, $4, $5, 'png', $6, $7, (SELECT requester_id FROM tickets WHERE number = $2), ${NOW}, ${deleted ? NOW : "NULL"}) RETURNING id`,
        [
            crypto.randomUUID(), ticket, values.reply ?? null, values.position ?? 1,
            values.key ?? `ticket-attachments/${crypto.randomUUID()}.png`, name, values.size ?? 1024,
        ],
    );
    return rows[0]!.id;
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

const check = (constraint: string) => ({ code: "23514", constraint });

describe("ticket_replies (ticket_reply_attachment)", () => {
    it.each([
        ["version 1", { version: 1 }, "ticket_replies_version_min"],
        ["a blank body", { body: " \t\n " }, "ticket_replies_body_not_blank"],
        ["a body with no deleted mark", { body: null }, "ticket_replies_body_deleted_pair"],
        ["a deleted mark with a body", { deleted: true }, "ticket_replies_body_deleted_pair"],
        ["a hash that is not 64 hex characters", { hash: "xyz" }, "ticket_replies_request_hash_format"],
        ["an uppercase hash", { hash: "A".repeat(64) }, "ticket_replies_request_hash_format"],
    ] satisfies [string, ReplyValues, string][])("refuses %s with its named CHECK", async (_label, values, constraint) => {
        const failure = await inRollback(async (fixture) => insertReply(fixture, await insertTicket(fixture), values));
        expect(failure).toEqual(check(constraint));
    });

    it("accepts a live reply with version 2 and a deleted reply with no body", async () => {
        const failure = await inRollback(async (fixture) => {
            const ticket = await insertTicket(fixture);
            await insertReply(fixture, ticket, { version: 2 });
            await insertReply(fixture, ticket, { version: 3, body: null, deleted: true });
        });
        expect(failure).toBeNull();
    });

    it("keeps (ticket_number, version) unique", async () => {
        const failure = await inRollback(async (fixture) => {
            const ticket = await insertTicket(fixture);
            await insertReply(fixture, ticket, { version: 2 });
            await insertReply(fixture, ticket, { version: 2 });
        });
        expect(failure).toEqual({ code: "23505", constraint: "ticket_replies_ticket_number_version_key" });
    });

    it("keeps (sender_id, idempotency_key) unique, also across two tickets", async () => {
        const key = crypto.randomUUID();
        const failure = await inRollback(async (fixture) => {
            await insertReply(fixture, await insertTicket(fixture), { key });
            await insertReply(fixture, await insertTicket(fixture), { key });
        });
        expect(failure).toEqual({ code: "23505", constraint: "ticket_replies_sender_id_idempotency_key_key" });
    });

    it("lets another person use the same key", async () => {
        const key = crypto.randomUUID();
        const failure = await inRollback(async (fixture) => {
            await insertReply(fixture, await insertTicket(fixture), { key });
            const other = await seedFixture();
            await insertReply(other, await insertTicket(other), { key });
        });
        expect(failure).toBeNull();
    });
});

describe("ticket_attachments (ticket_reply_attachment)", () => {
    it.each([
        ["position 0", { position: 0 }, "ticket_attachments_position_range"],
        ["position 4", { position: 4 }, "ticket_attachments_position_range"],
        ["size 0", { size: 0 }, "ticket_attachments_size_range"],
        ["size 5,242,881", { size: 5_242_881 }, "ticket_attachments_size_range"],
        ["a name with no deleted mark missing (name null, live)", { name: null }, "ticket_attachments_name_deleted_pair"],
        ["a deleted mark with a name", { deleted: true }, "ticket_attachments_name_deleted_pair"],
        ["a blank name", { name: "  \t " }, "ticket_attachments_name_not_blank"],
    ] satisfies [string, AttachmentValues, string][])("refuses %s with its named CHECK", async (_label, values, constraint) => {
        const failure = await inRollback(async (fixture) => insertAttachment(await insertTicket(fixture), values));
        expect(failure).toEqual(check(constraint));
    });

    it("accepts the boundary values: positions 1 and 3, sizes 1 and 5,242,880, and a deleted file with no name", async () => {
        const failure = await inRollback(async (fixture) => {
            const ticket = await insertTicket(fixture);
            await insertAttachment(ticket, { position: 1, size: 1 });
            await insertAttachment(ticket, { position: 3, size: 5_242_880 });
            await insertAttachment(ticket, { position: 2, name: null, deleted: true });
        });
        expect(failure).toBeNull();
    });

    it("keeps object_key unique", async () => {
        const key = `ticket-attachments/${crypto.randomUUID()}.png`;
        const failure = await inRollback(async (fixture) => {
            const ticket = await insertTicket(fixture);
            await insertAttachment(ticket, { position: 1, key });
            await insertAttachment(ticket, { position: 2, key });
        });
        expect(failure).toEqual({ code: "23505", constraint: "ticket_attachments_object_key_key" });
    });

    it("refuses a second create file at the same position (partial unique index)", async () => {
        const failure = await inRollback(async (fixture) => {
            const ticket = await insertTicket(fixture);
            await insertAttachment(ticket, { position: 1 });
            await insertAttachment(ticket, { position: 1 });
        });
        expect(failure).toEqual({ code: "23505", constraint: "ticket_attachments_create_position_key" });
    });

    it("allows position 1 in a create request and in two replies, and refuses it twice in one reply", async () => {
        const allowed = await inRollback(async (fixture) => {
            const ticket = await insertTicket(fixture);
            const first = await insertReply(fixture, ticket, { version: 2 });
            const second = await insertReply(fixture, ticket, { version: 3 });
            await insertAttachment(ticket, { position: 1 });
            await insertAttachment(ticket, { position: 1, reply: first });
            await insertAttachment(ticket, { position: 1, reply: second });
        });
        const refused = await inRollback(async (fixture) => {
            const ticket = await insertTicket(fixture);
            const reply = await insertReply(fixture, ticket);
            await insertAttachment(ticket, { position: 1, reply });
            await insertAttachment(ticket, { position: 1, reply });
        });
        expect(allowed).toBeNull();
        expect(refused).toEqual({ code: "23505", constraint: "ticket_attachments_reply_id_position_key" });
    });

    it("refuses a file that names a reply of another ticket (composite key, BR14 data side)", async () => {
        const failure = await inRollback(async (fixture) => {
            const own = await insertTicket(fixture);
            const other = await insertTicket(fixture);
            const reply = await insertReply(fixture, other);
            await insertAttachment(own, { reply });
        });
        expect(failure).toEqual({ code: "23503", constraint: "ticket_attachments_reply_id_ticket_number_fkey" });
    });
});

describe("storage_cleanup and the link table (ticket_reply_attachment)", () => {
    const insertCleanup = (attempts: number, key = `ticket-attachments/${crypto.randomUUID()}.png`) =>
        client.query(
            `INSERT INTO storage_cleanup (id, object_key, reason, attempts, created_at) VALUES ($1, $2, 'orphan_upload', $3, ${NOW})`,
            [crypto.randomUUID(), key, attempts],
        );

    it("refuses attempts below 0 and accepts 0", async () => {
        expect(await inRollback(() => insertCleanup(-1))).toEqual(check("storage_cleanup_attempts_nonneg"));
        expect(await inRollback(() => insertCleanup(0))).toBeNull();
    });

    it("keeps the cleanup key unique", async () => {
        const key = `ticket-attachments/${crypto.randomUUID()}.png`;
        const failure = await inRollback(async () => {
            await insertCleanup(0, key);
            await insertCleanup(0, key);
        });
        expect(failure).toEqual({ code: "23505", constraint: "storage_cleanup_object_key_key" });
    });

    it("declares the six keys of the new tables as RESTRICT", async () => {
        const names = [
            "ticket_replies_ticket_number_fkey", "ticket_replies_sender_id_fkey",
            "ticket_attachments_ticket_number_fkey", "ticket_attachments_reply_id_ticket_number_fkey",
            "ticket_attachment_links_attachment_id_fkey", "ticket_attachment_links_person_id_fkey",
        ];
        const { rows } = await client.query<{ constraint_name: string; delete_rule: string }>(
            `SELECT constraint_name, delete_rule FROM information_schema.referential_constraints
             WHERE constraint_schema = 'public' AND constraint_name = ANY($1) ORDER BY constraint_name`,
            [names],
        );
        expect(rows).toEqual([...names].sort().map((constraint_name) => ({ constraint_name, delete_rule: "RESTRICT" })));
    });

    it("refuses to delete a person or a ticket that has a reply (BR26 data side)", async () => {
        await client.query("BEGIN");
        try {
            const fixture = await seedFixture();
            const ticket = await insertTicket(fixture);
            await insertReply(fixture, ticket);
            const run = (sql: string, id: string | number) =>
                client.query(`SAVEPOINT attempt`).then(() => client.query(sql, [id])).then(
                    () => null,
                    (caught: PgFailure) => client.query("ROLLBACK TO SAVEPOINT attempt").then(() => ({ code: caught.code, constraint: caught.constraint })),
                );
            const person = await run("DELETE FROM persons WHERE id = $1", fixture.person);
            // Postgres 16 reports a RESTRICT delete as 23503, a newer server as 23001 (L065). The named key is the same.
            expect(person?.constraint).toBeString();
            expect(["23001", "23503"]).toContain(person?.code ?? "no error");
            const row = await run("DELETE FROM tickets WHERE number = $1", ticket);
            expect(["23001", "23503"]).toContain(row?.code ?? "no error");
        } finally {
            await client.query("ROLLBACK");
        }
    });
});

describe("migration ticket_reply_attachment (data side)", () => {
    it("adds the three change types", async () => {
        const { rows } = await client.query<{ enumlabel: string }>(
            `SELECT e.enumlabel FROM pg_enum e JOIN pg_type t ON t.oid = e.enumtypid
             WHERE t.typname = 'TicketChangeType' ORDER BY e.enumsortorder`,
        );
        const labels = rows.map((row) => row.enumlabel);
        expect(labels).toEqual(expect.arrayContaining(["replied", "reply_deleted", "attachment_deleted"]));
    });

    it("inserts no row in the migration SQL (BR12 data side)", () => {
        const folder = join(MIGRATIONS, "20261216151011_ticket_reply_attachment");
        const sql = readFileSync(join(folder, "migration.sql"), "utf8");
        expect(sql).not.toMatch(/INSERT\s+INTO/i);
    });
});
