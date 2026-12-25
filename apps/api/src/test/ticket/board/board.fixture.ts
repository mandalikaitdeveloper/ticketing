import type { Category, Ticket, TicketBoardCard, TicketBoardColumn } from "@prisma/client";
import { PERMISSIONS } from "../../../lib/permissions.js";
import prisma from "../../../config/prisma.js";
import {
    addHelpers, cleanupTickets, createPerson, insertTicket, presetKeys, seedCategory, sessionOf, waitUntil, lockWaiters,
    type TestPerson,
} from "../ticket.fixture.js";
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

/** `["Belum mulai: A, B", "Dikerjakan: C"]`: the short form of a stored board, for one `toEqual`. */
export async function boardSummary(number: number): Promise<string[]> {
    return (await storedBoard(number)).map((column) => `${column.name}${column.is_done ? "*" : ""}: ${column.cards.map((card) => card.title).join(", ")}`);
}

/**
 * Hold the board row lock of one ticket, start the callers, wait until `waiters` sessions wait for a lock, then release (N2, L036, L042).
 * `.then()` on each call starts its Prisma work before the wait, so the call reaches the lock.
 */
export async function raceOnBoardLock(number: number, waiters: number, start: () => Promise<unknown>[]): Promise<PromiseSettledResult<unknown>[]> {
    let release!: () => void;
    const released = new Promise<void>((resolve) => { release = resolve; });
    let taken!: () => void;
    const lockTaken = new Promise<void>((resolve) => { taken = resolve; });
    const holder = prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT ticket_number FROM ticket_boards WHERE ticket_number = ${number} FOR UPDATE`;
        taken();
        await released;
    }, { timeout: 20_000 });
    await lockTaken;
    const calls = start().map((call): Promise<PromiseSettledResult<unknown>> =>
        call.then((value) => ({ status: "fulfilled", value }), (reason: unknown) => ({ status: "rejected", reason })));
    await waitUntil(async () => (await lockWaiters()) >= waiters);
    release();
    await holder;
    return Promise.all(calls);
}

/** Delete the board rows of the tickets of one test file (cards, columns, boards: children first), then the ticket rows (L144). */
export async function cleanupBoards(prefix: string): Promise<void> {
    const numbers = (await prisma.ticket.findMany({ where: { requester: { sub: { startsWith: prefix } } }, select: { number: true } })).map((row) => row.number);
    await prisma.ticketBoardCard.deleteMany({ where: { ticket_number: { in: numbers } } });
    await prisma.ticketBoardColumn.deleteMany({ where: { ticket_number: { in: numbers } } });
    await prisma.ticketBoard.deleteMany({ where: { ticket_number: { in: numbers } } });
    await cleanupTickets(prefix);
}

export const failure = (promise: Promise<unknown>) => promise.then(() => null, (error: unknown) => error);
