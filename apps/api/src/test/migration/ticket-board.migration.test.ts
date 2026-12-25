import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { Client } from "pg";
import { env } from "../../config/env.js";

// Run only this path: bun run --cwd apps/api test:migration (L120).
// Proves the three tables, the constraints, and the hand SQL of migration ticket_board on the real migrated tables (L021, L210):
// the partial unique `ticket_board_columns_one_done`, the expression unique `ticket_board_columns_name_ci`, the four CHECKs,
// the composite foreign key of a card, and the RESTRICT keys. Every case runs in a transaction that rolls back.
const client = new Client({ connectionString: env.DATABASE_URL });

beforeAll(async () => {
    await client.connect();
});
afterAll(async () => {
    await client.end();
});

const NOW = "NOW() AT TIME ZONE 'UTC'";
const HASH = "a".repeat(64);

type Fixture = { person: string; ticketA: number; ticketB: number };
type PgFailure = { code?: string; constraint?: string };

async function insertPerson(label: string): Promise<string> {
    const id = crypto.randomUUID();
    await client.query(
        `INSERT INTO persons (id, sub, email, name, is_system, last_login_at, created_at, updated_at)
         VALUES ($1, $2, $3, $4, false, ${NOW}, ${NOW}, ${NOW})`,
        [id, `sub-${id}`, `${label}-${id}@test.local`, label],
    );
    return id;
}

async function insertTicket(requester: string, categoryId: string): Promise<number> {
    const { rows } = await client.query<{ number: number }>(
        `INSERT INTO tickets (requester_id, category_id, type, title, description, status, idempotency_key, request_hash, created_at, updated_at)
         VALUES ($1, $2, 'incident', 'Printer error', 'The printer does not start.', 'new', $3, $4, ${NOW}, ${NOW})
         RETURNING number`,
        [requester, categoryId, crypto.randomUUID(), HASH],
    );
    return rows[0]!.number;
}

/** One person and two tickets, so a case can put a column on one board and a card on another. */
async function seedFixture(): Promise<Fixture> {
    const person = await insertPerson("Budi");
    const { rows: categories } = await client.query<{ id: string }>("SELECT id FROM categories ORDER BY sort_order LIMIT 1");
    return { person, ticketA: await insertTicket(person, categories[0]!.id), ticketB: await insertTicket(person, categories[0]!.id) };
}

const insertBoard = (fixture: Fixture, ticket: number) =>
    client.query("INSERT INTO ticket_boards (ticket_number, created_by_id) VALUES ($1, $2)", [ticket, fixture.person]);

async function insertColumn(ticket: number, name: string, position: number, isDone = false): Promise<string> {
    const id = crypto.randomUUID();
    await client.query(
        `INSERT INTO ticket_board_columns (id, ticket_number, name, position, is_done, updated_at) VALUES ($1, $2, $3, $4, $5, ${NOW})`,
        [id, ticket, name, position, isDone],
    );
    return id;
}

async function insertCard(
    fixture: Fixture,
    ticket: number,
    column: string,
    title: string,
    position: number,
    people: { creator?: string; updater?: string } = {},
): Promise<string> {
    const id = crypto.randomUUID();
    await client.query(
        `INSERT INTO ticket_board_cards (id, ticket_number, column_id, title, position, created_by_id, updated_by_id, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, ${NOW})`,
        [id, ticket, column, title, position, people.creator ?? fixture.person, people.updater ?? people.creator ?? fixture.person],
    );
    return id;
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

/** A board of ticket A with one column, ready for a case. */
const withBoard = async (fixture: Fixture) => {
    await insertBoard(fixture, fixture.ticketA);
};

const unique = (constraint: string): PgFailure => ({ code: "23505", constraint });
const check = (constraint: string): PgFailure => ({ code: "23514", constraint });
const foreignKey = (constraint: string): PgFailure => ({ code: "23503", constraint });
/**
 * An ON DELETE RESTRICT refusal is 23503 on Postgres 16 and 23001 on a newer server. Accept both and assert the constraint name (L214).
 */
const RESTRICT_CODES = ["23001", "23503"];
const expectRestrict = (failure: PgFailure | null, constraint: string): void => {
    expect(failure?.constraint).toBe(constraint);
    expect(RESTRICT_CODES).toContain(failure?.code ?? "no error");
};

describe("ticket board migration (ticket_board)", () => {
    describe("tables and constraint names", () => {
        it("creates the three tables", async () => {
            const { rows } = await client.query<{ table_name: string }>(
                "SELECT table_name FROM information_schema.tables WHERE table_schema = current_schema() AND table_name LIKE 'ticket_board%' ORDER BY table_name",
            );
            expect(rows.map((row) => row.table_name)).toEqual(["ticket_board_cards", "ticket_board_columns", "ticket_boards"]);
        });

        it("names the four CHECKs, the foreign keys, and the partial and expression indexes", async () => {
            const { rows: constraints } = await client.query<{ conname: string }>(
                "SELECT conname FROM pg_constraint WHERE conrelid IN ('ticket_boards'::regclass, 'ticket_board_columns'::regclass, 'ticket_board_cards'::regclass)",
            );
            const names = new Set(constraints.map((row) => row.conname));
            for (const expected of [
                "ticket_board_columns_name_not_blank", "ticket_board_columns_position_range",
                "ticket_board_cards_title_not_blank", "ticket_board_cards_position_range",
                "ticket_boards_ticket_number_fkey", "ticket_boards_created_by_id_fkey",
                "ticket_board_columns_ticket_number_fkey",
                "ticket_board_cards_column_id_ticket_number_fkey", "ticket_board_cards_assignee_id_fkey",
                "ticket_board_cards_created_by_id_fkey", "ticket_board_cards_updated_by_id_fkey",
            ]) expect(names.has(expected)).toBe(true);
            const { rows: indexes } = await client.query<{ indexname: string; indexdef: string }>(
                "SELECT indexname, indexdef FROM pg_indexes WHERE tablename = 'ticket_board_columns'",
            );
            const byName = new Map(indexes.map((row) => [row.indexname, row.indexdef]));
            expect(byName.get("ticket_board_columns_one_done")).toContain("WHERE is_done");
            expect(byName.get("ticket_board_columns_name_ci")).toContain("lower((name)::text)");
        });
    });

    describe("ticket_board_columns_one_done (BR9, AB7)", () => {
        it("refuses a second done column on one board", async () => {
            const failure = await inRollback(async (fixture) => {
                await withBoard(fixture);
                await insertColumn(fixture.ticketA, "Selesai", 0, true);
                await insertColumn(fixture.ticketA, "Uji coba", 1, true);
            });
            expect(failure).toEqual(unique("ticket_board_columns_one_done"));
        });

        it("accepts one done column on each of two boards, and many normal columns on one board", async () => {
            expect(await inRollback(async (fixture) => {
                await withBoard(fixture);
                await insertBoard(fixture, fixture.ticketB);
                await insertColumn(fixture.ticketA, "Selesai", 0, true);
                await insertColumn(fixture.ticketB, "Selesai", 0, true);
                await insertColumn(fixture.ticketA, "Belum mulai", 1);
                await insertColumn(fixture.ticketA, "Dikerjakan", 2);
            })).toBeNull();
        });
    });

    describe("ticket_board_columns_name_ci (BR7)", () => {
        it("refuses a column name that differs only by case on one board", async () => {
            const failure = await inRollback(async (fixture) => {
                await withBoard(fixture);
                await insertColumn(fixture.ticketA, "Dikerjakan", 0);
                await insertColumn(fixture.ticketA, "dikerjakan", 1);
            });
            expect(failure).toEqual(unique("ticket_board_columns_name_ci"));
        });

        it("accepts the same name on two boards", async () => {
            expect(await inRollback(async (fixture) => {
                await withBoard(fixture);
                await insertBoard(fixture, fixture.ticketB);
                await insertColumn(fixture.ticketA, "Dikerjakan", 0);
                await insertColumn(fixture.ticketB, "Dikerjakan", 0);
            })).toBeNull();
        });
    });

    describe("the four CHECKs", () => {
        it("refuses a blank column name", async () => {
            const failure = await inRollback(async (fixture) => {
                await withBoard(fixture);
                await insertColumn(fixture.ticketA, "   ", 0);
            });
            expect(failure).toEqual(check("ticket_board_columns_name_not_blank"));
        });

        it("refuses a column position outside 0..9 and accepts the bounds", async () => {
            const high = await inRollback(async (fixture) => {
                await withBoard(fixture);
                await insertColumn(fixture.ticketA, "Sepuluh", 10);
            });
            const low = await inRollback(async (fixture) => {
                await withBoard(fixture);
                await insertColumn(fixture.ticketA, "Minus", -1);
            });
            expect(high).toEqual(check("ticket_board_columns_position_range"));
            expect(low).toEqual(check("ticket_board_columns_position_range"));
            expect(await inRollback(async (fixture) => {
                await withBoard(fixture);
                await insertColumn(fixture.ticketA, "Awal", 0);
                await insertColumn(fixture.ticketA, "Akhir", 9);
            })).toBeNull();
        });

        it("refuses a blank card title", async () => {
            const failure = await inRollback(async (fixture) => {
                await withBoard(fixture);
                const column = await insertColumn(fixture.ticketA, "Belum mulai", 0);
                await insertCard(fixture, fixture.ticketA, column, " \t ", 0);
            });
            expect(failure).toEqual(check("ticket_board_cards_title_not_blank"));
        });

        it("refuses a card position of -1 with SQLSTATE 23514 and the constraint name", async () => {
            const failure = await inRollback(async (fixture) => {
                await withBoard(fixture);
                const column = await insertColumn(fixture.ticketA, "Belum mulai", 0);
                await insertCard(fixture, fixture.ticketA, column, "Kartu", -1);
            });
            expect(failure).toEqual(check("ticket_board_cards_position_range"));
        });

        it("refuses a card position outside 0..199 and accepts the bounds", async () => {
            const high = await inRollback(async (fixture) => {
                await withBoard(fixture);
                const column = await insertColumn(fixture.ticketA, "Belum mulai", 0);
                await insertCard(fixture, fixture.ticketA, column, "Kartu", 200);
            });
            expect(high).toEqual(check("ticket_board_cards_position_range"));
            expect(await inRollback(async (fixture) => {
                await withBoard(fixture);
                const column = await insertColumn(fixture.ticketA, "Belum mulai", 0);
                await insertCard(fixture, fixture.ticketA, column, "Awal", 0);
                await insertCard(fixture, fixture.ticketA, column, "Akhir", 199);
            })).toBeNull();
        });
    });

    describe("composite foreign key of a card (AB3)", () => {
        it("refuses a card whose column belongs to the board of another ticket", async () => {
            const failure = await inRollback(async (fixture) => {
                await insertBoard(fixture, fixture.ticketA);
                await insertBoard(fixture, fixture.ticketB);
                const columnOfB = await insertColumn(fixture.ticketB, "Belum mulai", 0);
                await insertCard(fixture, fixture.ticketA, columnOfB, "Kartu", 0);
            });
            expect(failure).toEqual(foreignKey("ticket_board_cards_column_id_ticket_number_fkey"));
        });

        it("accepts a card on a column of its own board", async () => {
            expect(await inRollback(async (fixture) => {
                await withBoard(fixture);
                const column = await insertColumn(fixture.ticketA, "Belum mulai", 0);
                await insertCard(fixture, fixture.ticketA, column, "Kartu", 0);
            })).toBeNull();
        });
    });

    describe("RESTRICT keys (BR10, BR25)", () => {
        it("refuses the delete of a column that holds a card", async () => {
            const failure = await inRollback(async (fixture) => {
                await withBoard(fixture);
                const column = await insertColumn(fixture.ticketA, "Belum mulai", 0);
                await insertCard(fixture, fixture.ticketA, column, "Kartu", 0);
                await client.query("DELETE FROM ticket_board_columns WHERE id = $1", [column]);
            });
            expectRestrict(failure, "ticket_board_cards_column_id_ticket_number_fkey");
        });

        it("accepts the delete of an empty column", async () => {
            expect(await inRollback(async (fixture) => {
                await withBoard(fixture);
                const column = await insertColumn(fixture.ticketA, "Belum mulai", 0);
                await client.query("DELETE FROM ticket_board_columns WHERE id = $1", [column]);
            })).toBeNull();
        });

        it("refuses the delete of a board that has a column", async () => {
            const failure = await inRollback(async (fixture) => {
                await withBoard(fixture);
                await insertColumn(fixture.ticketA, "Belum mulai", 0);
                await client.query("DELETE FROM ticket_boards WHERE ticket_number = $1", [fixture.ticketA]);
            });
            expectRestrict(failure, "ticket_board_columns_ticket_number_fkey");
        });

        it("refuses the delete of a ticket that has a board", async () => {
            const failure = await inRollback(async (fixture) => {
                await withBoard(fixture);
                await client.query("DELETE FROM tickets WHERE number = $1", [fixture.ticketA]);
            });
            expectRestrict(failure, "ticket_boards_ticket_number_fkey");
        });

        it("refuses the delete of the person who created a card, and of the person who changed it last, each on its own foreign key", async () => {
            const creator = await inRollback(async (fixture) => {
                await withBoard(fixture);
                const column = await insertColumn(fixture.ticketA, "Belum mulai", 0);
                const maker = await insertPerson("Maker");
                await insertCard(fixture, fixture.ticketA, column, "Kartu", 0, { creator: maker, updater: fixture.person });
                await client.query("DELETE FROM persons WHERE id = $1", [maker]);
            });
            const updater = await inRollback(async (fixture) => {
                await withBoard(fixture);
                const column = await insertColumn(fixture.ticketA, "Belum mulai", 0);
                const editor = await insertPerson("Editor");
                await insertCard(fixture, fixture.ticketA, column, "Kartu", 0, { creator: fixture.person, updater: editor });
                await client.query("DELETE FROM persons WHERE id = $1", [editor]);
            });
            expectRestrict(creator, "ticket_board_cards_created_by_id_fkey");
            expectRestrict(updater, "ticket_board_cards_updated_by_id_fkey");
        });

        it("refuses the delete of the person who created a board, or who is a card assignee", async () => {
            // The creators below own no ticket, so no other key fires first.
            const boardOnly = await inRollback(async (fixture) => {
                const other = await insertPerson("Sari");
                await client.query("INSERT INTO ticket_boards (ticket_number, created_by_id) VALUES ($1, $2)", [fixture.ticketA, other]);
                await client.query("DELETE FROM persons WHERE id = $1", [other]);
            });
            expectRestrict(boardOnly, "ticket_boards_created_by_id_fkey");
            const assignee = await inRollback(async (fixture) => {
                await withBoard(fixture);
                const column = await insertColumn(fixture.ticketA, "Belum mulai", 0);
                const other = await insertPerson("Dodi");
                const card = await insertCard(fixture, fixture.ticketA, column, "Kartu", 0);
                await client.query("UPDATE ticket_board_cards SET assignee_id = $1 WHERE id = $2", [other, card]);
                await client.query("DELETE FROM persons WHERE id = $1", [other]);
            });
            expectRestrict(assignee, "ticket_board_cards_assignee_id_fkey");
        });
    });
});
