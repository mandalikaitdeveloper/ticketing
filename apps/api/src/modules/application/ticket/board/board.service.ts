import { Prisma } from "@prisma/client";
import type { TicketStatusDTO } from "@ticketing/shared/enums";
import { scopeCovers, ticketScope } from "@ticketing/shared/rbac/scope";
import prisma from "../../../../config/prisma.js";
import { businessNow } from "../../../../lib/clock.js";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "../../../../lib/errors.js";
import { isPrismaUniqueError } from "../../../../lib/prisma-errors.js";
import { jakartaToday } from "../../../../lib/working-time.js";
import { TX_OPTIONS, assertTicketNumber, readHelperIds, requirePerson, ticketNotFound } from "../ticket.service.js";
import type { SessionActor } from "../ticket.utils.js";
import {
    BOARD_MAX_CARDS, BOARD_MAX_COLUMNS, TICKET_BOARD_ERROR,
    type RequestTicketBoardCardCreateDTO, type RequestTicketBoardCardMoveDTO, type RequestTicketBoardCardUpdateDTO,
    type RequestTicketBoardColumnCreateDTO, type RequestTicketBoardColumnMoveDTO, type RequestTicketBoardColumnRenameDTO,
    type ResponseTicketBoardCardDTO, type ResponseTicketBoardDTO,
} from "./board.schema.js";

/**
 * The board of a ticket (docs/modules/ticket/board/flow.md). A board belongs to one ticket and is optional (BR1). Only the IT side reads
 * it: the `board` family of `ticketScope` covers `read-all` and the PIC or a helper with `read-assigned` (BR3). A board write never changes
 * the ticket, its history, or its version (BR20).
 */

type Tx = Prisma.TransactionClient;

/** The ticket facts that decide the scope and the window of one request. The helper ids are read after the lock (ADR 0025). */
type TicketFacts = { number: number; status: TicketStatusDTO; assignee_id: string | null; requester_id: string; helper_ids: string[] };

/** The board changes only while the ticket has a PIC and one of these statuses (BR6). */
const EDITABLE_STATUSES: readonly TicketStatusDTO[] = ["new", "in_progress", "waiting_requester"];
const windowOpen = (ticket: Pick<TicketFacts, "status" | "assignee_id">): boolean =>
    ticket.assignee_id !== null && EDITABLE_STATUSES.includes(ticket.status);

const PERSON_SELECT = { select: { id: true, name: true } } as const;

/** A `@db.Date` column comes back as a UTC midnight. The wire value is the same calendar day as a string, with no time zone step (api.md). */
const dateString = (value: Date): string => value.toISOString().slice(0, 10);

/**
 * The board answer of one ticket, read with the transaction that the caller holds: three queries, the persons joined, no query per row
 * (D09, BR26). `can_edit` is the `boardEdit` family AND the open window (BR5, BR6). `is_late`, `is_member`, and `progress` are computed
 * here and never stored (BR16, BR17, BR18). `now` is one value for the answer.
 */
async function readBoardAnswer(tx: Tx, ticket: TicketFacts, personId: string, session: SessionActor, now: Date): Promise<ResponseTicketBoardDTO> {
    const canEdit = windowOpen(ticket) && scopeCovers(ticketScope(session.keys).boardEdit, personId, ticket);
    const board = await tx.ticketBoard.findUnique({ where: { ticket_number: ticket.number }, select: { created_at: true } });
    if (!board) return { can_edit: canEdit, board: null };
    const order = [{ position: "asc" as const }, { created_at: "asc" as const }, { id: "asc" as const }];
    const columns = await tx.ticketBoardColumn.findMany({
        where: { ticket_number: ticket.number },
        select: { id: true, name: true, position: true, is_done: true },
        orderBy: order,
    });
    const cards = await tx.ticketBoardCard.findMany({
        where: { ticket_number: ticket.number },
        select: {
            id: true, column_id: true, title: true, notes: true, target_date: true, position: true, created_at: true, updated_at: true,
            assignee: PERSON_SELECT, created_by: PERSON_SELECT, updated_by: PERSON_SELECT,
        },
        orderBy: order,
    });
    const doneColumns = new Set(columns.filter((column) => column.is_done).map((column) => column.id));
    const today = jakartaToday(now);
    const members = new Set([...(ticket.assignee_id !== null ? [ticket.assignee_id] : []), ...ticket.helper_ids]);
    const byColumn = new Map<string, ResponseTicketBoardCardDTO[]>();
    for (const card of cards) {
        const targetDate = card.target_date === null ? null : dateString(card.target_date);
        const list = byColumn.get(card.column_id) ?? [];
        list.push({
            id: card.id,
            title: card.title,
            notes: card.notes,
            target_date: targetDate,
            is_late: targetDate !== null && !doneColumns.has(card.column_id) && targetDate < today,
            position: card.position,
            assignee: card.assignee === null ? null : { id: card.assignee.id, name: card.assignee.name, is_member: members.has(card.assignee.id) },
            created_by: card.created_by,
            updated_by: card.updated_by,
            created_at: card.created_at,
            updated_at: card.updated_at,
        });
        byColumn.set(card.column_id, list);
    }
    return {
        can_edit: canEdit,
        board: {
            created_at: board.created_at,
            progress: { done: cards.filter((card) => doneColumns.has(card.column_id)).length, total: cards.length },
            columns: columns.map((column) => ({ ...column, cards: byColumn.get(column.id) ?? [] })),
        },
    };
}

/**
 * The board of one ticket for a reader (`GET /board`, flow.md → Read sequence). One read-only transaction at `RepeatableRead`: the
 * scope, the window, the membership marks, the columns, and the cards come from one snapshot. The read takes no lock. A ticket that is
 * missing and a ticket outside the `board` family give the same 404 (BR3, AB2). The route guard refused a person with no read key.
 */
export async function getBoard(sub: string, number: number, session: SessionActor, now: Date = businessNow()): Promise<ResponseTicketBoardDTO> {
    const person = await requirePerson(sub);
    assertTicketNumber(number);
    return prisma.$transaction(async (tx) => {
        const row = await tx.ticket.findUnique({ where: { number }, select: { number: true, status: true, assignee_id: true, requester_id: true } });
        if (!row) throw ticketNotFound();
        const ticket: TicketFacts = { ...row, helper_ids: await readHelperIds(tx, number) };
        if (!scopeCovers(ticketScope(session.keys).board, person.id, ticket)) throw ticketNotFound();
        return readBoardAnswer(tx, ticket, person.id, session, now);
    }, { ...TX_OPTIONS, isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
}

// ---- Errors (api.md → Error codes). The messages are Indonesian; the codes come from the shared contract. ----

const CODE = TICKET_BOARD_ERROR;
const editForbidden = () => new ForbiddenError("Anda hanya dapat melihat papan ini, tidak dapat mengubahnya", CODE.BOARD_EDIT_FORBIDDEN);
const readOnly = () => new ConflictError("Papan hanya dapat dilihat: tiket belum punya penanggung jawab atau sudah tidak aktif", CODE.BOARD_READ_ONLY);
const boardNotFound = () => new NotFoundError("Papan belum dibuat untuk tiket ini", CODE.BOARD_NOT_FOUND);
const boardExists = () => new ConflictError("Tiket ini sudah punya papan", CODE.BOARD_EXISTS);
const columnNotFound = () => new NotFoundError("Kolom tidak ditemukan", CODE.BOARD_COLUMN_NOT_FOUND);
const cardNotFound = () => new NotFoundError("Kartu tidak ditemukan", CODE.BOARD_CARD_NOT_FOUND);
const columnLimit = () => new ConflictError(`Papan maksimal ${BOARD_MAX_COLUMNS} kolom`, CODE.BOARD_COLUMN_LIMIT);
const columnNameTaken = () => new ConflictError("Nama kolom sudah dipakai di papan ini", CODE.BOARD_COLUMN_NAME_TAKEN);
const columnNotEmpty = () => new ConflictError("Kolom masih berisi kartu. Pindahkan kartunya dahulu", CODE.BOARD_COLUMN_NOT_EMPTY);
const doneColumn = () => new ConflictError("Kolom selesai tidak dapat dihapus. Pindahkan tanda selesai ke kolom lain dahulu", CODE.BOARD_DONE_COLUMN);
const cardLimit = () => new ConflictError(`Papan maksimal ${BOARD_MAX_CARDS} kartu`, CODE.BOARD_CARD_LIMIT);
const assigneeInvalid = () =>
    new ValidationError(
        "Validasi gagal",
        [{ code: "custom", path: ["assignee_id"], message: "Pelaksana kartu harus penanggung jawab atau helper tiket ini" }],
        422,
        CODE.BOARD_CARD_ASSIGNEE_INVALID,
    );

// ---- The write shape (flow.md → Write sequence) ----

/** What a write returns: the whole board answer and the change for the activity log, or `null` when nothing changed (flow.md → Done mark). */
export type BoardWriteResult = { answer: ResponseTicketBoardDTO; change: string | null };

type WriteContext = { ticket: TicketFacts; personId: string };

/** The default columns of a new board (BR2). Selesai is the done column. */
const DEFAULT_COLUMNS = [
    { name: "Belum mulai", is_done: false },
    { name: "Dikerjakan", is_done: false },
    { name: "Selesai", is_done: true },
] as const;

const ORDER = [{ position: "asc" as const }, { created_at: "asc" as const }, { id: "asc" as const }];

/**
 * Steps 3 to 7 of the write sequence, inside the transaction of the caller, in the lock order of flow.md: the ticket row `FOR SHARE`, the
 * helper ids in a query of their own, then the board row `FOR UPDATE` (ADR 0025, D14, L061). The checks run in the order of
 * api.md → Error codes: the `board` family (404), the `boardEdit` family (403), the window (409), the board row (404 or, on create, 409).
 * The write never touches the ticket row, so no `version`, no `updated_at`, and no history row change (BR20).
 */
async function lockBoard(tx: Tx, number: number, personId: string, session: SessionActor, mode: "existing" | "create"): Promise<WriteContext> {
    const [locked] = await tx.$queryRaw<Array<Omit<TicketFacts, "helper_ids">>>`
        SELECT number, status, assignee_id, requester_id FROM tickets WHERE number = ${number} FOR SHARE`;
    if (!locked) throw ticketNotFound();
    const ticket: TicketFacts = { ...locked, helper_ids: await readHelperIds(tx, number) };
    const scope = ticketScope(session.keys);
    if (!scopeCovers(scope.board, personId, ticket)) throw ticketNotFound();
    if (!scopeCovers(scope.boardEdit, personId, ticket)) throw editForbidden();
    if (!windowOpen(ticket)) throw readOnly();
    const [board] = await tx.$queryRaw<Array<{ ticket_number: number }>>`
        SELECT ticket_number FROM ticket_boards WHERE ticket_number = ${number} FOR UPDATE`;
    if (mode === "create" && board) throw boardExists();
    if (mode === "existing" && !board) throw boardNotFound();
    return { ticket, personId };
}

/** Step 10: read the answer inside the transaction, after the write (flow.md). `change` goes to the controller for the activity log. */
async function finishWrite(tx: Tx, context: WriteContext, session: SessionActor, change: string | null): Promise<BoardWriteResult> {
    return { answer: await readBoardAnswer(tx, context.ticket, context.personId, session, businessNow()), change };
}

/** A copy of `list` with `item` inserted at `position`, clamped to the list (flow.md → Order: past the end means last). */
function placeAt<T>(list: readonly T[], item: T, position: number): T[] {
    const copy = [...list];
    copy.splice(Math.min(Math.max(position, 0), copy.length), 0, item);
    return copy;
}

/**
 * Whether another column of the board has the name, compared in SQL with Postgres `lower()`: the same function as the unique index
 * `ticket_board_columns_name_ci`, so the pre-check and the index never disagree (BR7). JavaScript `toLowerCase()` folds some Unicode
 * letters differently. The index stays the backstop (P2002 maps to 409).
 */
async function columnNameInUse(tx: Tx, number: number, name: string, exceptId: string | null): Promise<boolean> {
    const rows = await tx.$queryRaw<Array<{ found: number }>>`
        SELECT 1 AS found FROM ticket_board_columns
        WHERE ticket_number = ${number} AND lower(name) = lower(${name}::text) ${exceptId === null ? Prisma.empty : Prisma.sql`AND id <> ${exceptId}`}
        LIMIT 1`;
    return rows.length > 0;
}

const findColumn = async (tx: Tx, number: number, id: string) => {
    const column = await tx.ticketBoardColumn.findFirst({ where: { id, ticket_number: number }, select: { id: true, name: true, position: true, is_done: true } });
    if (!column) throw columnNotFound();
    return column;
};

const findCard = async (tx: Tx, number: number, id: string) => {
    const card = await tx.ticketBoardCard.findFirst({ where: { id, ticket_number: number }, select: { id: true, title: true, column_id: true, assignee_id: true } });
    if (!card) throw cardNotFound();
    return card;
};

/**
 * Write the final order of the columns of one board with one tagged `UPDATE ... FROM (VALUES ...)` (flow.md → Order, D09). Only a column
 * whose position changed, or the moved one, is in the statement. The moved column gets `updated_at`; a neighbour keeps its metadata.
 */
async function writeColumnOrder(
    tx: Tx,
    number: number,
    current: ReadonlyArray<{ id: string; position: number }>,
    finalIds: readonly string[],
    movedId: string | null,
): Promise<void> {
    const before = new Map(current.map((column) => [column.id, column.position]));
    const changed = finalIds.flatMap((id, position) => (before.get(id) !== position || id === movedId ? [{ id, position }] : []));
    if (changed.length === 0) return;
    const values = changed.map(({ id, position }) => Prisma.sql`(${id}::text, ${position}::int)`);
    const touched = movedId === null
        ? Prisma.empty
        : Prisma.sql`, updated_at = CASE WHEN c.id = ${movedId}::text THEN (statement_timestamp() AT TIME ZONE 'UTC') ELSE c.updated_at END`;
    await tx.$executeRaw`
        UPDATE ticket_board_columns AS c SET position = v.position ${touched}
        FROM (VALUES ${Prisma.join(values)}) AS v(id, position)
        WHERE c.id = v.id AND c.ticket_number = ${number}`;
}

/**
 * Write the final order of the cards of one column, with one statement (D09). `moved` is the card that the editor moved: it gets
 * `updated_at` and `updated_by_id` in the same statement, because raw SQL skips `@updatedAt` (BR21). A neighbour keeps its metadata.
 */
async function writeCardOrder(
    tx: Tx,
    number: number,
    columnId: string,
    current: ReadonlyArray<{ id: string; position: number; column_id: string }>,
    finalIds: readonly string[],
    moved: { id: string; actorId: string } | null,
): Promise<void> {
    const before = new Map(current.map((card) => [card.id, card]));
    const changed = finalIds.flatMap((id, position) => {
        const card = before.get(id);
        return card === undefined || card.position !== position || card.column_id !== columnId || id === moved?.id ? [{ id, position }] : [];
    });
    if (changed.length === 0) return;
    const values = changed.map(({ id, position }) => Prisma.sql`(${id}::text, ${position}::int)`);
    const touched = moved === null
        ? Prisma.empty
        : Prisma.sql`,
            updated_at = CASE WHEN c.id = ${moved.id}::text THEN (statement_timestamp() AT TIME ZONE 'UTC') ELSE c.updated_at END,
            updated_by_id = CASE WHEN c.id = ${moved.id}::text THEN ${moved.actorId}::text ELSE c.updated_by_id END`;
    await tx.$executeRaw`
        UPDATE ticket_board_cards AS c SET position = v.position, column_id = ${columnId}::text ${touched}
        FROM (VALUES ${Prisma.join(values)}) AS v(id, position)
        WHERE c.id = v.id AND c.ticket_number = ${number}`;
}

const cardsOf = (tx: Tx, number: number, columnIds: string[]) =>
    tx.ticketBoardCard.findMany({
        where: { ticket_number: number, column_id: { in: columnIds } },
        select: { id: true, column_id: true, position: true },
        orderBy: ORDER,
    });

// ---- Board and columns ----

/** Create the board with the three default columns (BR2). A parallel second create hits the primary key: 409 `BOARD_EXISTS` (AC3). */
export async function createBoard(sub: string, number: number, session: SessionActor): Promise<BoardWriteResult> {
    const person = await requirePerson(sub);
    assertTicketNumber(number);
    return prisma.$transaction(async (tx) => {
        const context = await lockBoard(tx, number, person.id, session, "create");
        try {
            await tx.ticketBoard.create({ data: { ticket_number: number, created_by_id: person.id } });
        } catch (error) {
            if (isPrismaUniqueError(error)) throw boardExists();
            throw error;
        }
        await tx.ticketBoardColumn.createMany({
            data: DEFAULT_COLUMNS.map((column, position) => ({ ticket_number: number, name: column.name, position, is_done: column.is_done })),
        });
        return finishWrite(tx, context, session, "buat papan");
    }, TX_OPTIONS);
}

/** Add a column at the end (BR7, BR8). The limit answers before the name (api.md → Error codes). */
export async function addColumn(sub: string, number: number, body: RequestTicketBoardColumnCreateDTO, session: SessionActor): Promise<BoardWriteResult> {
    const person = await requirePerson(sub);
    assertTicketNumber(number);
    return prisma.$transaction(async (tx) => {
        const context = await lockBoard(tx, number, person.id, session, "existing");
        const columns = await tx.ticketBoardColumn.findMany({ where: { ticket_number: number }, select: { id: true } });
        if (columns.length >= BOARD_MAX_COLUMNS) throw columnLimit();
        if (await columnNameInUse(tx, number, body.name, null)) throw columnNameTaken();
        try {
            await tx.ticketBoardColumn.create({ data: { ticket_number: number, name: body.name, position: columns.length } });
        } catch (error) {
            // The unique index `ticket_board_columns_name_ci` is the backstop of the pre-check (BR7).
            if (isPrismaUniqueError(error)) throw columnNameTaken();
            throw error;
        }
        return finishWrite(tx, context, session, "tambah kolom");
    }, TX_OPTIONS);
}

/** Rename a column (BR7). The column may change only the case of its own name. */
export async function renameColumn(
    sub: string,
    number: number,
    columnId: string,
    body: RequestTicketBoardColumnRenameDTO,
    session: SessionActor,
): Promise<BoardWriteResult> {
    const person = await requirePerson(sub);
    assertTicketNumber(number);
    return prisma.$transaction(async (tx) => {
        const context = await lockBoard(tx, number, person.id, session, "existing");
        await findColumn(tx, number, columnId);
        if (await columnNameInUse(tx, number, body.name, columnId)) throw columnNameTaken();
        try {
            await tx.ticketBoardColumn.update({ where: { id: columnId }, data: { name: body.name } });
        } catch (error) {
            if (isPrismaUniqueError(error)) throw columnNameTaken();
            throw error;
        }
        return finishWrite(tx, context, session, "ubah nama kolom");
    }, TX_OPTIONS);
}

/** Put a column at `position` (BR11). A position past the end puts it last (flow.md → Order). */
export async function moveColumn(
    sub: string,
    number: number,
    columnId: string,
    body: RequestTicketBoardColumnMoveDTO,
    session: SessionActor,
): Promise<BoardWriteResult> {
    const person = await requirePerson(sub);
    assertTicketNumber(number);
    return prisma.$transaction(async (tx) => {
        const context = await lockBoard(tx, number, person.id, session, "existing");
        await findColumn(tx, number, columnId);
        const columns = await tx.ticketBoardColumn.findMany({ where: { ticket_number: number }, select: { id: true, position: true }, orderBy: ORDER });
        const rest = columns.filter((column) => column.id !== columnId).map((column) => column.id);
        await writeColumnOrder(tx, number, columns, placeAt(rest, columnId, body.position), columnId);
        return finishWrite(tx, context, session, "geser kolom");
    }, TX_OPTIONS);
}

/**
 * Move the done mark to this column (BR9). When the column is already done, nothing changes: the answer is the board and `change` is null,
 * so the controller writes no log row. Else clear the mark, then set it, in one transaction. The partial unique index refuses a second one.
 */
export async function markColumnDone(sub: string, number: number, columnId: string, session: SessionActor): Promise<BoardWriteResult> {
    const person = await requirePerson(sub);
    assertTicketNumber(number);
    return prisma.$transaction(async (tx) => {
        const context = await lockBoard(tx, number, person.id, session, "existing");
        const column = await findColumn(tx, number, columnId);
        if (column.is_done) return finishWrite(tx, context, session, null);
        await tx.ticketBoardColumn.updateMany({ where: { ticket_number: number, is_done: true }, data: { is_done: false } });
        await tx.ticketBoardColumn.update({ where: { id: columnId }, data: { is_done: true } });
        return finishWrite(tx, context, session, "pindahkan tanda kolom selesai");
    }, TX_OPTIONS);
}

/** Delete an empty column that is not the done column (BR9, BR10). The done check answers before the empty check (api.md → Error codes). */
export async function deleteColumn(sub: string, number: number, columnId: string, session: SessionActor): Promise<BoardWriteResult> {
    const person = await requirePerson(sub);
    assertTicketNumber(number);
    return prisma.$transaction(async (tx) => {
        const context = await lockBoard(tx, number, person.id, session, "existing");
        const column = await findColumn(tx, number, columnId);
        if (column.is_done) throw doneColumn();
        if ((await tx.ticketBoardCard.count({ where: { column_id: columnId } })) > 0) throw columnNotEmpty();
        await tx.ticketBoardColumn.delete({ where: { id: columnId } });
        const columns = await tx.ticketBoardColumn.findMany({ where: { ticket_number: number }, select: { id: true, position: true }, orderBy: ORDER });
        await writeColumnOrder(tx, number, columns, columns.map((item) => item.id), null);
        return finishWrite(tx, context, session, "hapus kolom");
    }, TX_OPTIONS);
}

// ---- Cards ----

/** Add a card at the bottom of the column (BR12, BR13, BR14). The column check answers before the card limit. */
export async function addCard(sub: string, number: number, body: RequestTicketBoardCardCreateDTO, session: SessionActor): Promise<BoardWriteResult> {
    const person = await requirePerson(sub);
    assertTicketNumber(number);
    return prisma.$transaction(async (tx) => {
        const context = await lockBoard(tx, number, person.id, session, "existing");
        const column = await findColumn(tx, number, body.column_id);
        const cards = await tx.ticketBoardCard.findMany({ where: { ticket_number: number }, select: { column_id: true } });
        if (cards.length >= BOARD_MAX_CARDS) throw cardLimit();
        await tx.ticketBoardCard.create({
            data: {
                ticket_number: number, column_id: column.id, title: body.title, position: cards.filter((card) => card.column_id === column.id).length,
                created_by_id: person.id, updated_by_id: person.id,
            },
        });
        return finishWrite(tx, context, session, "tambah kartu");
    }, TX_OPTIONS);
}

/** The `YYYY-MM-DD` of the request as the `@db.Date` value, with no time zone step (api.md). */
const dateColumn = (value: string): Date => new Date(`${value}T00:00:00.000Z`);

/**
 * Change the fields that the request names (BR12, BR15). A card assignee that differs from the stored one must be the PIC or a helper
 * read after the lock (AB4). The stored value passes even when that person left the ticket (BR16). The last write wins (BR22).
 */
export async function updateCard(
    sub: string,
    number: number,
    cardId: string,
    body: RequestTicketBoardCardUpdateDTO,
    session: SessionActor,
): Promise<BoardWriteResult> {
    const person = await requirePerson(sub);
    assertTicketNumber(number);
    return prisma.$transaction(async (tx) => {
        const context = await lockBoard(tx, number, person.id, session, "existing");
        const card = await findCard(tx, number, cardId);
        const assigneeId = body.assignee_id === undefined || body.assignee_id === null ? body.assignee_id : body.assignee_id.toLowerCase();
        if (assigneeId !== undefined && assigneeId !== null && assigneeId !== card.assignee_id) {
            const { ticket } = context;
            const members = new Set([...(ticket.assignee_id !== null ? [ticket.assignee_id] : []), ...ticket.helper_ids]);
            if (!members.has(assigneeId)) throw assigneeInvalid();
        }
        await tx.ticketBoardCard.update({
            where: { id: cardId },
            data: {
                ...(body.title !== undefined ? { title: body.title } : {}),
                ...(body.notes !== undefined ? { notes: body.notes } : {}),
                ...(body.target_date !== undefined ? { target_date: body.target_date === null ? null : dateColumn(body.target_date) } : {}),
                ...(assigneeId !== undefined ? { assignee_id: assigneeId } : {}),
                updated_by_id: person.id,
            },
        });
        return finishWrite(tx, context, session, "ubah kartu");
    }, TX_OPTIONS);
}

/**
 * Put a card in `column_id` at `position` (BR14). Same column: one final list. Another column: the source list without the card and the
 * target list with it, two statements. The moved card gets `updated_at` and `updated_by_id`; a neighbour keeps its metadata (BR21).
 * A column of another board is not found by `id` AND `ticket_number`: 404 (AB3, AC28).
 */
export async function moveCard(
    sub: string,
    number: number,
    cardId: string,
    body: RequestTicketBoardCardMoveDTO,
    session: SessionActor,
): Promise<BoardWriteResult> {
    const person = await requirePerson(sub);
    assertTicketNumber(number);
    return prisma.$transaction(async (tx) => {
        const context = await lockBoard(tx, number, person.id, session, "existing");
        const card = await findCard(tx, number, cardId);
        const target = await findColumn(tx, number, body.column_id);
        const cards = await cardsOf(tx, number, [...new Set([card.column_id, target.id])]);
        const inTarget = cards.filter((item) => item.column_id === target.id && item.id !== card.id).map((item) => item.id);
        if (card.column_id !== target.id) {
            const inSource = cards.filter((item) => item.column_id === card.column_id && item.id !== card.id).map((item) => item.id);
            await writeCardOrder(tx, number, card.column_id, cards, inSource, null);
        }
        await writeCardOrder(tx, number, target.id, cards, placeAt(inTarget, card.id, body.position), { id: card.id, actorId: person.id });
        return finishWrite(tx, context, session, "pindahkan kartu");
    }, TX_OPTIONS);
}

/** Delete a card for good (BR23). The change text holds the card title: the activity log is the only audit of it (Q17, BR21). */
export async function deleteCard(sub: string, number: number, cardId: string, session: SessionActor): Promise<BoardWriteResult> {
    const person = await requirePerson(sub);
    assertTicketNumber(number);
    return prisma.$transaction(async (tx) => {
        const context = await lockBoard(tx, number, person.id, session, "existing");
        const card = await findCard(tx, number, cardId);
        await tx.ticketBoardCard.delete({ where: { id: cardId } });
        const rest = await cardsOf(tx, number, [card.column_id]);
        await writeCardOrder(tx, number, card.column_id, rest, rest.map((item) => item.id), null);
        return finishWrite(tx, context, session, `hapus kartu "${card.title}"`);
    }, TX_OPTIONS);
}
