import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { Client } from "pg";
import { env } from "../../config/env.js";

// Run only this path: bun test --serial src/test/migration/ticket-holiday-category.migration.test.ts
// Proves the table, the two hand-SQL CHECKs, and the default of migration ticket_holiday_category on the real migrated tables (L021).
// Every case runs in a transaction that rolls back, so no case leaves a row.
const client = new Client({ connectionString: env.DATABASE_URL });

beforeAll(async () => {
    await client.connect();
});
afterAll(async () => {
    await client.end();
});

const NOW = "NOW() AT TIME ZONE 'UTC'";

type PgFailure = { code?: string; constraint?: string };

/** Run `body` in a transaction that always rolls back. Returns the Postgres error of the body, or null. */
async function inRollback(body: () => Promise<unknown>): Promise<PgFailure | null> {
    await client.query("BEGIN");
    try {
        await body();
        return null;
    } catch (error) {
        const failure = error as PgFailure;
        return { code: failure.code, constraint: failure.constraint };
    } finally {
        await client.query("ROLLBACK");
    }
}

const insertHoliday = (date: string, name: string) =>
    client.query(`INSERT INTO holidays (date, name, created_at, updated_at) VALUES ($1::date, $2, ${NOW}, ${NOW})`, [date, name]);

const insertCategory = (name: string, sortOrder: number) =>
    client.query(
        `INSERT INTO categories (id, name, sort_order, is_active, created_at, updated_at) VALUES ($1, $2, $3, true, ${NOW}, ${NOW})`,
        [crypto.randomUUID(), name, sortOrder],
    );

describe("ticket holiday category migration (ticket_holiday_category)", () => {
    it("creates the table holidays with the primary key date of type date", async () => {
        const columns = await client.query<{ column_name: string; data_type: string; is_nullable: string }>(
            `SELECT column_name, data_type, is_nullable FROM information_schema.columns
             WHERE table_schema = 'public' AND table_name = 'holidays' AND column_name IN ('date', 'name')
             ORDER BY column_name`,
        );
        const key = await client.query<{ column_name: string }>(
            `SELECT kcu.column_name FROM information_schema.table_constraints tc
             JOIN information_schema.key_column_usage kcu ON kcu.constraint_name = tc.constraint_name AND kcu.table_schema = tc.table_schema
             WHERE tc.table_schema = 'public' AND tc.table_name = 'holidays' AND tc.constraint_type = 'PRIMARY KEY'`,
        );
        expect(columns.rows).toEqual([
            { column_name: "date", data_type: "date", is_nullable: "NO" },
            { column_name: "name", data_type: "character varying", is_nullable: "NO" },
        ]);
        expect(key.rows).toEqual([{ column_name: "date" }]);
    });

    it("accepts a holiday with a name", async () => {
        expect(await inRollback(() => insertHoliday("2026-12-25", "Natal"))).toBeNull();
    });

    // btrim trims spaces only, so a tab-only name passes the CHECK. The shared schema trims tabs before the service writes (data.md).
    it.each([[""], ["   "]])("refuses the blank name %j with holidays_name_not_blank", async (name) => {
        const failure = await inRollback(() => insertHoliday("2026-12-25", name));
        expect(failure).toEqual({ code: "23514", constraint: "holidays_name_not_blank" });
    });

    it("refuses a second row with the same date on the primary key (holiday BR2)", async () => {
        const failure = await inRollback(async () => {
            await insertHoliday("2026-12-25", "Natal");
            await insertHoliday("2026-12-25", "Christmas");
        });
        expect(failure).toEqual({ code: "23505", constraint: "holidays_pkey" });
    });

    it.each([[0], [1000], [-1]])("refuses sort_order %p on categories_sort_order_range", async (sortOrder) => {
        const failure = await inRollback(() => insertCategory(`Zzz ${sortOrder}`, sortOrder));
        expect(failure).toEqual({ code: "23514", constraint: "categories_sort_order_range" });
    });

    it.each([[1], [999]])("accepts sort_order %p", async (sortOrder) => {
        expect(await inRollback(() => insertCategory(`Zzz ${sortOrder}`, sortOrder))).toBeNull();
    });

    it("gives sort_order 1 to a category inserted without one", async () => {
        await client.query("BEGIN");
        try {
            const { rows } = await client.query<{ sort_order: number }>(
                `INSERT INTO categories (id, name, is_active, created_at, updated_at) VALUES ($1, 'Zzz default', true, ${NOW}, ${NOW}) RETURNING sort_order`,
                [crypto.randomUUID()],
            );
            expect(rows).toEqual([{ sort_order: 1 }]);
        } finally {
            await client.query("ROLLBACK");
        }
    });

    it("keeps every stored category order inside 1 to 999 (the S1 seed, the move of ticket BR42, or the test fixture)", async () => {
        const { rows } = await client.query<{ outside: string; total: string }>(
            "SELECT count(*) FILTER (WHERE sort_order NOT BETWEEN 1 AND 999)::text AS outside, count(*)::text AS total FROM categories",
        );
        expect(rows[0]!.outside).toBe("0");
        expect(Number(rows[0]!.total)).toBeGreaterThanOrEqual(5);
    });
});
