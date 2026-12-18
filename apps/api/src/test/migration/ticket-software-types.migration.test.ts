import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Client } from "pg";
import { env } from "../../config/env.js";

// Run only this path: bun run --cwd apps/api test:migration (L120).
// Proves the two migrations of ticket BR35 to BR44 on the real migrated database (L021):
// ticket_type_procurement (the enum value) and category_software_list (the category move).
// Every case runs in a transaction that rolls back, so no case leaves a row. The stored list depends on the run
// (resetDatabase() of ticket-notification.migration.test.ts restores the S1 names), so each case first rebuilds the
// S1 seed state inside its transaction, then runs the move file (data.md → Category move).
const MIGRATIONS = join(import.meta.dir, "../../../prisma/migrations");
const MOVE_SQL = readFileSync(join(MIGRATIONS, "20261218101400_category_software_list/migration.sql"), "utf8");
const ENUM_SQL = readFileSync(join(MIGRATIONS, "20261218101352_ticket_type_procurement/migration.sql"), "utf8");
const client = new Client({ connectionString: env.DATABASE_URL });
const NOW = "NOW() AT TIME ZONE 'UTC'";

beforeAll(async () => {
    await client.connect();
});
afterAll(async () => {
    await client.end();
});

/** Run `body` in a transaction that always rolls back. */
async function inRollback(body: () => Promise<void>): Promise<void> {
    await client.query("BEGIN");
    try {
        await body();
    } finally {
        await client.query("ROLLBACK");
    }
}

type Row = { name: string; sort_order: number; is_active: boolean };

/** The settings list of category.service.ts: every row, by `sort_order`, then `name` (category BR4). */
async function settingsList(): Promise<Row[]> {
    const { rows } = await client.query<Row>("SELECT name, sort_order, is_active FROM categories ORDER BY sort_order, name");
    return rows;
}

/** The form options of `GET /tickets/categories`: the active rows in the same order. */
async function formOptions(): Promise<string[]> {
    const { rows } = await client.query<{ name: string }>("SELECT name FROM categories WHERE is_active ORDER BY sort_order, name");
    return rows.map((row) => row.name);
}

/** The five S1 seed rows of the state before the release: only the S1 names, "ERP" back to "Aplikasi". */
async function restoreOldList(): Promise<void> {
    await client.query("DELETE FROM categories WHERE lower(name) NOT IN ('akun dan akses', 'aplikasi', 'erp', 'jaringan', 'perangkat kerja', 'lainnya')");
    await client.query("UPDATE categories SET name = 'Aplikasi' WHERE lower(name) = 'erp'");
    await client.query(
        `UPDATE categories AS c SET sort_order = v.sort_order, is_active = true
           FROM (VALUES ('akun dan akses', 1), ('aplikasi', 2), ('jaringan', 3), ('perangkat kerja', 4), ('lainnya', 5)) AS v(key, sort_order)
          WHERE lower(c.name) = v.key`,
    );
}

async function categoryId(name: string): Promise<string> {
    const { rows } = await client.query<{ id: string }>("SELECT id FROM categories WHERE lower(name) = lower($1)", [name]);
    return rows[0]!.id;
}

async function addCategory(name: string, sortOrder: number, active = true): Promise<string> {
    const id = crypto.randomUUID();
    await client.query(
        `INSERT INTO categories (id, name, sort_order, is_active, created_at, updated_at) VALUES ($1, $2, $3, $4, ${NOW}, ${NOW})`,
        [id, name, sortOrder, active],
    );
    return id;
}

async function addPerson(): Promise<string> {
    const id = crypto.randomUUID();
    await client.query(
        `INSERT INTO persons (id, sub, email, name, is_system, last_login_at, created_at, updated_at)
         VALUES ($1, $2, 'rina@test.local', 'Rina', false, ${NOW}, ${NOW}, ${NOW})`,
        [id, `sub-${id}`],
    );
    return id;
}

async function addTicket(person: string, category: string, type = "incident"): Promise<number> {
    const { rows } = await client.query<{ number: number }>(
        `INSERT INTO tickets (requester_id, category_id, type, title, description, idempotency_key, request_hash, created_at, updated_at)
         VALUES ($1, $2, $3::"TicketType", 'Laporan ERP tidak muncul', 'Laporan penjualan kosong.', $4, $5, ${NOW}, ${NOW}) RETURNING number`,
        [person, category, type, crypto.randomUUID(), "a".repeat(64)],
    );
    return rows[0]!.number;
}

type TicketState = { category: string; version: number; updated_at: Date };

async function ticketState(number: number): Promise<TicketState> {
    const { rows } = await client.query<TicketState>(
        "SELECT c.name AS category, t.version, t.updated_at FROM tickets t JOIN categories c ON c.id = t.category_id WHERE t.number = $1",
        [number],
    );
    return rows[0]!;
}

const MOVED_LIST: Row[] = [
    { name: "ERP", sort_order: 1, is_active: true },
    { name: "POS", sort_order: 2, is_active: true },
    { name: "HRIS", sort_order: 3, is_active: true },
    { name: "DRP", sort_order: 4, is_active: true },
    { name: "Lainnya", sort_order: 5, is_active: true },
    { name: "Akun dan akses", sort_order: 6, is_active: false },
    { name: "Jaringan", sort_order: 7, is_active: false },
    { name: "Perangkat kerja", sort_order: 8, is_active: false },
];

describe("migration ticket_type_procurement (BR35, H06)", () => {
    it("adds only the enum value procurement, last in the list", async () => {
        const { rows } = await client.query<{ value: string }>("SELECT unnest(enum_range(NULL::\"TicketType\"))::text AS value");
        expect(rows.map((row) => row.value)).toEqual(["incident", "service", "access", "project", "procurement"]);
        const statements = ENUM_SQL.split("\n").filter((line) => line.trim() !== "" && !line.trim().startsWith("--"));
        expect(statements).toEqual([`ALTER TYPE "TicketType" ADD VALUE 'procurement';`]);
    });

    it("the value is usable after the deploy: a procurement ticket is stored", async () => {
        await inRollback(async () => {
            const number = await addTicket(await addPerson(), await categoryId("Lainnya"), "procurement");
            const { rows } = await client.query<{ type: string; status: string }>("SELECT type::text, status::text FROM tickets WHERE number = $1", [number]);
            expect(rows[0]).toEqual({ type: "procurement", status: "new" });
        });
    });
});

describe("migration category_software_list (BR42 to BR44)", () => {
    it("AC74, AC76: a new deployment (the S1 seed, then the move) offers ERP, POS, HRIS, DRP, Lainnya; the old rows are inactive after Lainnya", async () => {
        await inRollback(async () => {
            await restoreOldList();
            await client.query(MOVE_SQL);
            expect(await formOptions()).toEqual(["ERP", "POS", "HRIS", "DRP", "Lainnya"]);
            expect(await settingsList()).toEqual(MOVED_LIST);
        });
    });

    it("a second run of the move gives the same rows", async () => {
        await inRollback(async () => {
            await restoreOldList();
            await client.query(MOVE_SQL);
            await client.query(MOVE_SQL);
            expect(await settingsList()).toEqual(MOVED_LIST);
        });
    });

    it("AC75: an existing deployment keeps every ticket on its row; Jaringan stays Jaringan, Aplikasi shows ERP", async () => {
        await inRollback(async () => {
            await restoreOldList();
            const person = await addPerson();
            const aplikasiId = await categoryId("Aplikasi");
            const network = await addTicket(person, await categoryId("Jaringan"));
            const app = await addTicket(person, aplikasiId);
            const before = [await ticketState(network), await ticketState(app)];
            const { rows: changes } = await client.query<{ count: string }>("SELECT count(*)::text AS count FROM ticket_changes");

            await client.query(MOVE_SQL);

            expect(await ticketState(network)).toEqual({ ...before[0]!, category: "Jaringan" });
            expect(await ticketState(app)).toEqual({ ...before[1]!, category: "ERP" });
            expect(await categoryId("ERP")).toBe(aplikasiId);
            expect(await formOptions()).toEqual(["ERP", "POS", "HRIS", "DRP", "Lainnya"]);
            expect(await settingsList()).toEqual(MOVED_LIST);
            const { rows: after } = await client.query<{ count: string }>("SELECT count(*)::text AS count FROM ticket_changes");
            expect(after[0]!.count).toBe(changes[0]!.count);
        });
    });

    it("AC77: a hand-typed 'pos' does not fail the move; exactly one active POS row keeps its id and tickets", async () => {
        await inRollback(async () => {
            await restoreOldList();
            const posId = await addCategory("pos", 6);
            const ticket = await addTicket(await addPerson(), posId);

            await client.query(MOVE_SQL);

            const { rows } = await client.query<{ id: string; name: string; is_active: boolean; sort_order: number }>(
                "SELECT id, name, is_active, sort_order FROM categories WHERE lower(name) = 'pos'",
            );
            expect(rows).toEqual([{ id: posId, name: "POS", is_active: true, sort_order: 2 }]);
            expect((await ticketState(ticket)).category).toBe("POS");
            expect(await settingsList()).toEqual(MOVED_LIST);
        });
    });

    it("an 'erp' row typed by hand next to Aplikasi: the Aplikasi tickets move to ERP and Aplikasi becomes inactive", async () => {
        await inRollback(async () => {
            await restoreOldList();
            const erpId = await addCategory("erp", 7);
            const person = await addPerson();
            const app = await addTicket(person, await categoryId("Aplikasi"));
            const own = await addTicket(person, erpId);
            const before = await ticketState(app);

            await client.query(MOVE_SQL);

            expect(await ticketState(app)).toEqual({ ...before, category: "ERP" });
            expect((await ticketState(own)).category).toBe("ERP");
            expect(await categoryId("ERP")).toBe(erpId);
            expect(await settingsList()).toEqual([...MOVED_LIST, { name: "Aplikasi", sort_order: 9, is_active: false }]);
        });
    });

    it("a renamed and inactive Lainnya comes back active; another IT Admin category keeps its name, number, and status", async () => {
        await inRollback(async () => {
            await restoreOldList();
            await client.query("UPDATE categories SET name = 'LAINNYA', is_active = false, sort_order = 99 WHERE lower(name) = 'lainnya'");
            await addCategory("Email", 4);
            await addCategory("Arsip", 50, false);

            await client.query(MOVE_SQL);

            expect(await formOptions()).toEqual(["ERP", "POS", "HRIS", "DRP", "Email", "Lainnya"]);
            const rows = await settingsList();
            expect(rows).toContainEqual({ name: "Email", sort_order: 4, is_active: true });
            expect(rows).toContainEqual({ name: "Arsip", sort_order: 50, is_active: false });
        });
    });

    it("a Lainnya renamed to another name stays as it is; the move adds a new active Lainnya", async () => {
        await inRollback(async () => {
            await restoreOldList();
            const lainnyaId = await categoryId("Lainnya");
            await client.query("UPDATE categories SET name = 'Umum', sort_order = 40 WHERE id = $1", [lainnyaId]);

            await client.query(MOVE_SQL);

            expect(await formOptions()).toEqual(["ERP", "POS", "HRIS", "DRP", "Lainnya", "Umum"]);
            expect(await categoryId("Lainnya")).not.toBe(lainnyaId);
            expect(await settingsList()).toContainEqual({ name: "Umum", sort_order: 40, is_active: true });
        });
    });

    it("AC78: after the move, the reactivate write puts Jaringan back in the form options", async () => {
        await inRollback(async () => {
            await restoreOldList();
            await client.query(MOVE_SQL);
            // The same write as reactivateCategory in category.service.ts (category BR7; its service path: category AC15).
            await client.query("UPDATE categories SET is_active = true WHERE lower(name) = 'jaringan' AND is_active = false");
            expect(await formOptions()).toEqual(["ERP", "POS", "HRIS", "DRP", "Lainnya", "Jaringan"]);
        });
    });
});
