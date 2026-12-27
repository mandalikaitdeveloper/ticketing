import type { Category, Ticket, TicketBoardCard, TicketBoardColumn } from "@prisma/client";
import { Client } from "pg";
import { env } from "../../../config/env.js";
import prisma from "../../../config/prisma.js";
import { PERMISSIONS } from "../../../lib/permissions.js";
import { addHelpers, cleanupTickets, createPerson, insertTicket, presetKeys, seedCategory, sessionOf, type TestPerson } from "../ticket.fixture.js";
import type { SessionActor } from "../../../modules/application/ticket/ticket.utils.js";

/**
 * The fixtures of the board tests (docs/modules/ticket/board/README.md → Acceptance criteria): ticket TKT-1 with PIC Budi, helper Sari,
 * Requester Rina, IT Admin Andi, and IT Staff Dodi who is not on the ticket. Every person carries the prefix of the test file.
 */
const P = PERMISSIONS.ticketing;

export type BoardWorld = {
    category: Category;
    rina: TestPerson;
    budi: TestPerson;
    sari: TestPerson;
    andi: TestPerson;
    dodi: TestPerson;
    /** An IT Admin with `ticket:read-all` only: reads every board, edits none (AC8, AB12). */
    viewer: TestPerson;
    /** A person with `ticket:read-all` and `ticket:work` and no `ticket:assign`, not on the ticket (N5: BOARD_EDIT_FORBIDDEN). */
    wanda: TestPerson;
    sessions: Record<"budi" | "sari" | "andi" | "dodi" | "viewer" | "wanda" | "rina", SessionActor>;
};

const KEYS = {
    rina: presetKeys({ requester: true }),
    // IT Staff preset: `ticket:read-assigned` and `ticket:work`.
    budi: presetKeys({ it_staff: true }),
    sari: presetKeys({ it_staff: true }),
    dodi: presetKeys({ it_staff: true }),
    // IT Admin preset: `ticket:read-all` and `ticket:assign`.
    andi: presetKeys({ it_admin: true }),
    viewer: [P.ticketReadAll],
    wanda: [P.ticketReadAll, P.ticketWork],
};

export async function createBoardWorld(prefix: string): Promise<BoardWorld> {
    const rina = await createPerson(prefix, "rina", { name: "Rina", departmentSlug: `${prefix}gudang` });
    const budi = await createPerson(prefix, "budi", { name: "Budi", keys: { it_staff: true } });
    const sari = await createPerson(prefix, "sari", { name: "Sari", keys: { it_staff: true } });
    const andi = await createPerson(prefix, "andi", { name: "Andi", keys: { it_admin: true } });
    const dodi = await createPerson(prefix, "dodi", { name: "Dodi", keys: { it_staff: true } });
    const viewer = await createPerson(prefix, "viewer", { name: "Viewer", keys: {}, extraKeys: [P.ticketReadAll] });
    const wanda = await createPerson(prefix, "wanda", { name: "Wanda", keys: {}, extraKeys: [P.ticketReadAll, P.ticketWork] });
    return {
        category: await seedCategory(),
        rina, budi, sari, andi, dodi, viewer, wanda,
        sessions: Object.fromEntries(Object.entries(KEYS).map(([who, keys]) => [who, sessionOf(keys)])) as BoardWorld["sessions"],
    };
}

/** A ticket as TKT-1: PIC Budi, helper Sari, status `in_progress`, requester Rina. `overrides` change the status or the PIC. */
export async function insertBoardTicket(
    world: BoardWorld,
    overrides: Parameters<typeof insertTicket>[2] = {},
    helpers: readonly TestPerson[] = [world.sari],
): Promise<Ticket> {
    const ticket = await insertTicket(world.rina, world.category, { assignee_id: world.budi.person.id, status: "in_progress", version: 4, ...overrides });
    if (helpers.length > 0 && ticket.assignee_id !== null) await addHelpers(ticket, ...helpers);
    return ticket;
}

export const DEFAULT_COLUMNS = [
    { name: "Belum mulai", is_done: false },
    { name: "Dikerjakan", is_done: false },
    { name: "Selesai", is_done: true },
] as const;

/** A board with the three default columns, written straight through Prisma (not through the service). */
export async function insertBoard(
    ticket: Pick<Ticket, "number">,
    creator: TestPerson,
    columns: readonly { name: string; is_done?: boolean }[] = DEFAULT_COLUMNS,
): Promise<TicketBoardColumn[]> {
    await prisma.ticketBoard.create({ data: { ticket_number: ticket.number, created_by_id: creator.person.id } });
    const rows: TicketBoardColumn[] = [];
    for (const [position, column] of columns.entries()) {
        rows.push(await prisma.ticketBoardColumn.create({
            data: { ticket_number: ticket.number, name: column.name, position, is_done: column.is_done ?? false },
        }));
    }
    return rows;
}

type CardOverrides = { notes?: string; target_date?: string | null; assignee?: TestPerson | null; updater?: TestPerson };

export const insertCard = (
    ticket: Pick<Ticket, "number">,
    column: Pick<TicketBoardColumn, "id">,
    creator: TestPerson,
    title: string,
    position: number,
    overrides: CardOverrides = {},
): Promise<TicketBoardCard> =>
    prisma.ticketBoardCard.create({
        data: {
            ticket_number: ticket.number, column_id: column.id, title, position,
            notes: overrides.notes ?? "",
            target_date: overrides.target_date ? new Date(`${overrides.target_date}T00:00:00.000Z`) : null,
            assignee_id: overrides.assignee?.person.id ?? null,
            created_by_id: creator.person.id,
            updated_by_id: (overrides.updater ?? creator).person.id,
        },
    });

/** Many cards in one column in one query. Used for the caps of BR13 and the load of BR26. */
export const insertCards = (
    ticket: Pick<Ticket, "number">,
    column: Pick<TicketBoardColumn, "id">,
    creator: TestPerson,
    count: number,
    firstPosition = 0,
    label = "Kartu",
) =>
    prisma.ticketBoardCard.createMany({
        data: Array.from({ length: count }, (_, index) => ({
            ticket_number: ticket.number, column_id: column.id, title: `${label} ${firstPosition + index}`, position: firstPosition + index,
            created_by_id: creator.person.id, updated_by_id: creator.person.id,
        })),
    });

/** The stored board of a ticket: columns by position with their cards by position, for an assertion on the order and the names. */
export async function storedBoard(number: number) {
    const columns = await prisma.ticketBoardColumn.findMany({ where: { ticket_number: number }, orderBy: [{ position: "asc" }, { created_at: "asc" }, { id: "asc" }] });
    const cards = await prisma.ticketBoardCard.findMany({ where: { ticket_number: number }, orderBy: [{ position: "asc" }, { created_at: "asc" }, { id: "asc" }] });
    return columns.map((column) => ({ ...column, cards: cards.filter((card) => card.column_id === column.id) }));
}

/** Every stored row of the three board tables, all columns, ordered by key: the strict before and after of a race (CODE r3 F3). */
export async function storedBoardRows(number: number) {
    return {
        boards: await prisma.ticketBoard.findMany({ where: { ticket_number: number }, orderBy: { ticket_number: "asc" } }),
        columns: await prisma.ticketBoardColumn.findMany({ where: { ticket_number: number }, orderBy: { id: "asc" } }),
        cards: await prisma.ticketBoardCard.findMany({ where: { ticket_number: number }, orderBy: { id: "asc" } }),
    };
}

/** `["Belum mulai: A, B", "Dikerjakan: C"]`: the short form of a stored board, for one `toEqual`. */
export async function boardSummary(number: number): Promise<string[]> {
    return (await storedBoard(number)).map((column) => `${column.name}${column.is_done ? "*" : ""}: ${column.cards.map((card) => card.title).join(", ")}`);
}

/**
 * The race helpers hold a row lock with a separate `pg` client, so the holder and the lock count never take a connection of the
 * Prisma pool (10 connections). A caller that waits for the lock keeps its connection; a pool that is full would hang the count.
 * The client closes on any failure of the set-up, also after the lock was taken (CODE r2 T F6).
 */
async function openHolder(lockSql: string, values: unknown[]) {
    // The timeouts end a stuck holder before the test timeout (60 s), so it fails and closes instead of outliving the test (CODE r3 F2).
    const config = {
        connectionString: env.DATABASE_URL, connectionTimeoutMillis: 10_000, statement_timeout: 30_000, lock_timeout: 30_000,
        idle_in_transaction_session_timeout: 45_000,
    };
    const client = new Client(config);
    // The observer runs in autocommit on its own connection: inside the open transaction of the holder, `pg_stat_activity` keeps one
    // snapshot, so a waiter that starts later would be missed (CODE r3 F1).
    const observer = new Client({ ...config, idle_in_transaction_session_timeout: undefined });
    let pid: number;
    try {
        await Promise.all([client.connect(), observer.connect()]);
        await client.query("BEGIN");
        await client.query(lockSql, values);
        const { rows: [self] } = await client.query<{ pid: number }>("SELECT pg_backend_pid() AS pid");
        pid = self!.pid;
    } catch (error) {
        await Promise.all([client.end().catch(() => undefined), observer.end().catch(() => undefined)]);
        throw error;
    }
    // Only the sessions that the holder blocks, with the sessions queued behind them (a waiter for a row lock queues behind the first waiter).
    const waiting = async (): Promise<number> => {
        const { rows } = await observer.query<{ waiting: number }>(
            `WITH RECURSIVE chain(pid) AS (
                SELECT pid FROM pg_stat_activity WHERE datname = current_database() AND $1::int = ANY(pg_blocking_pids(pid))
                UNION
                SELECT a.pid FROM pg_stat_activity a JOIN chain ON chain.pid = ANY(pg_blocking_pids(a.pid)) WHERE a.datname = current_database()
            ) SELECT COUNT(*)::int AS waiting FROM chain`,
            [pid],
        );
        return rows[0]?.waiting ?? 0;
    };
    /** Run `write` (a statement of a ticket writer) and commit. A failure rolls back; both connections always close. */
    const release = async (write?: { text: string; values: unknown[] }) => {
        try {
            if (write) await client.query(write.text, write.values);
            await client.query("COMMIT");
        } catch (error) {
            await client.query("ROLLBACK").catch(() => undefined);
            throw error;
        } finally {
            await Promise.all([client.end().catch(() => undefined), observer.end().catch(() => undefined)]);
        }
    };
    return { waiting, release };
}

type Holder = Awaited<ReturnType<typeof openHolder>>;
const holdBoardLock = (number: number) => openHolder("SELECT ticket_number FROM ticket_boards WHERE ticket_number = $1 FOR UPDATE", [number]);
const holdTicketLock = (number: number) => openHolder("SELECT number FROM tickets WHERE number = $1 FOR UPDATE", [number]);

/**
 * Poll the lock count until `count` sessions wait. The first poll comes after a pause: a poll loop that starts at once starved the
 * new connections of the Prisma pool in this runner, so the count stayed at 1 until the timeout.
 */
async function waitForWaiters(waiting: () => Promise<number>, count: number): Promise<void> {
    await Bun.sleep(100);
    for (let attempt = 0; attempt < 100; attempt += 1) {
        if ((await waiting()) >= count) return;
        await Bun.sleep(50);
    }
    throw new Error(`race setup timed out: fewer than ${count} sessions wait for the board lock`);
}

const settle = (call: Promise<unknown>): Promise<PromiseSettledResult<unknown>> =>
    call.then((value): PromiseSettledResult<unknown> => ({ status: "fulfilled", value }), (reason: unknown): PromiseSettledResult<unknown> => ({ status: "rejected", reason }));

/**
 * Run one race: `arrange` starts the calls (and waits for them to queue). The lock is always released and the holder and every started
 * call are awaited before the helper returns or throws, so no write of a failed race runs on into the cleanup of the next test
 * (CODE r1 C1 F1, CODE r2 T F2).
 */
async function runRace(
    holder: Holder,
    arrange: (calls: Promise<PromiseSettledResult<unknown>>[]) => Promise<void>,
    beforeRelease?: () => void,
    write?: { text: string; values: unknown[] },
): Promise<PromiseSettledResult<unknown>[]> {
    const calls: Promise<PromiseSettledResult<unknown>>[] = [];
    let failure: unknown = null;
    try {
        await arrange(calls);
        beforeRelease?.();
    } catch (error) {
        failure = error;
    }
    await holder.release(write).catch((error: unknown) => { failure ??= error; });
    const results = await Promise.all(calls);
    if (failure !== null) throw failure;
    return results;
}

/**
 * Hold the board row lock of one ticket, start every caller, wait until `waiters` sessions wait for it, then release (N2, L036).
 * The `.then()` of `settle` starts each call before the wait (L042). Every caller reaches the lock before any of them can commit.
 */
export async function raceOnBoardLock(number: number, waiters: number, start: () => Promise<unknown>[], beforeRelease?: () => void) {
    const holder = await holdBoardLock(number);
    return runRace(holder, async (calls) => {
        calls.push(...start().map(settle));
        await waitForWaiters(holder.waiting, waiters);
    }, beforeRelease);
}

/**
 * The same race with a fixed arrival order: call 1 waits for the lock, then call 2 starts and waits, and so on. The lock queue is first in,
 * first out, so the calls commit in the order of the list. It sets "the later commit wins" (AC39) and the order of a delete and a move (AC21).
 */
export async function raceInOrder(number: number, starts: Array<() => Promise<unknown>>, beforeRelease?: () => void) {
    const holder = await holdBoardLock(number);
    return runRace(holder, async (calls) => {
        for (const [index, start] of starts.entries()) {
            calls.push(settle(start()));
            await waitForWaiters(holder.waiting, index + 1);
        }
    }, beforeRelease);
}

/**
 * Hold the ticket row `FOR UPDATE` like a ticket writer and start the calls one by one: each waits in the lock chain of the holder, in
 * this order. Then the holder runs `write` (a statement of the ticket writer, for example a helper delete) and commits, and the calls run in
 * the order of the lock queue (CODE r1 C1 F2, C2 F2; CODE r2 T F1). The count includes only sessions blocked by the holder.
 */
export async function raceBehindTicketWriter(number: number, starts: Array<() => Promise<unknown>>, write?: { text: string; values: unknown[] }) {
    const holder = await holdTicketLock(number);
    return runRace(holder, async (calls) => {
        for (const [index, start] of starts.entries()) {
            calls.push(settle(start()));
            await waitForWaiters(holder.waiting, index + 1);
        }
    }, undefined, write);
}

/** Delete the board rows of the tickets of one test file (cards, columns, boards: children first), then the ticket rows (L144). */
export async function cleanupBoards(prefix: string): Promise<void> {
    const numbers = (await prisma.ticket.findMany({ where: { requester: { sub: { startsWith: prefix } } }, select: { number: true } })).map((row) => row.number);
    await prisma.ticketBoardCard.deleteMany({ where: { ticket_number: { in: numbers } } });
    await prisma.ticketBoardColumn.deleteMany({ where: { ticket_number: { in: numbers } } });
    await prisma.ticketBoard.deleteMany({ where: { ticket_number: { in: numbers } } });
    await cleanupTickets(prefix);
}

/**
 * Force a failure of the activity log insert of `board.route.test.ts` while `run` works (BR21, Q18; T04: no Prisma mock). A `spyOn` on
 * `prisma.loggingActivity.create` does not reach the model delegate of the Prisma proxy, so a temporary BEFORE INSERT trigger raises the
 * exception instead. The trigger fires only for an email with the prefix `tbo-` of that file. The tests run serial on the `_test` database.
 */
export async function withFailingLogInsert<T>(run: () => Promise<T>): Promise<T> {
    try {
        await prisma.$executeRaw`
            CREATE OR REPLACE FUNCTION board_test_fail_log() RETURNS trigger LANGUAGE plpgsql AS $$
            BEGIN RAISE EXCEPTION 'forced logging_activities failure'; END $$`;
        await prisma.$executeRaw`
            CREATE TRIGGER board_test_fail_log BEFORE INSERT ON logging_activities FOR EACH ROW
            WHEN (NEW.email LIKE 'tbo-%') EXECUTE FUNCTION board_test_fail_log()`;
        return await run();
    } finally {
        // Each object is dropped on its own, so a failed trigger drop never leaves the function behind.
        try {
            await prisma.$executeRaw`DROP TRIGGER IF EXISTS board_test_fail_log ON logging_activities`;
        } finally {
            await prisma.$executeRaw`DROP FUNCTION IF EXISTS board_test_fail_log()`;
        }
    }
}

export const failure = (promise: Promise<unknown>) => promise.then(() => null, (error: unknown) => error);
