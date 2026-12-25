import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import prisma from "../../../config/prisma.js";
import {
    addCard, addColumn, createBoard, deleteCard, deleteColumn, markColumnDone, moveCard, moveColumn, renameColumn, updateCard,
} from "../../../modules/application/ticket/board/board.service.js";
import { resolveTicket } from "../../../modules/application/ticket/work/work.service.js";
import { installFakeStorage, type FakeStorage } from "../../helpers/fake-storage.js";
import { presetKeys, sessionOf } from "../ticket.fixture.js";
import {
    boardSummary, cleanupBoards, createBoardWorld, failure, insertBoard, insertBoardTicket, insertCard, insertCards, storedBoard, type BoardWorld,
} from "./board.fixture.js";

// T9: the writes of the board (AC2, AC3, AC7, AC9, AC11 to AC24, AC26, AC27, AC29, AC30, AC31 write part, AC37, AC38, AC41, AC44, AB3, AB4, AB6, AB9).
// Races are in board-race.service.test.ts. Prefix `tbw-`. A write answers the whole board and the change text for the activity log.
const PREFIX = "tbw-";

let world: BoardWorld;
let fake: FakeStorage;

beforeEach(async () => {
    fake = installFakeStorage();
    world = await createBoardWorld(PREFIX);
});
afterEach(async () => {
    fake.restore();
    await cleanupBoards(PREFIX);
});

/** A ticket with the default board and the three columns, as `[todo, doing, done]`. */
async function openBoard(overrides: Parameters<typeof insertBoardTicket>[1] = {}) {
    const ticket = await insertBoardTicket(world, overrides);
    const columns = await insertBoard(ticket, world.budi);
    return { ticket, todo: columns[0]!, doing: columns[1]!, done: columns[2]! };
}

const names = (answer: { board: { columns: { name: string }[] } | null }) => answer.board?.columns.map((column) => column.name);

describe("createBoard (BR2)", () => {
    test("AC2: creates the board with Belum mulai, Dikerjakan, Selesai in that order, and Selesai is the done column", async () => {
        const ticket = await insertBoardTicket(world);

        const { answer, change } = await createBoard(world.budi.sub, ticket.number, world.sessions.budi);

        expect(answer.board?.columns.map((column) => [column.name, column.position, column.is_done])).toEqual([
            ["Belum mulai", 0, false], ["Dikerjakan", 1, false], ["Selesai", 2, true],
        ]);
        expect(answer.board?.progress).toEqual({ done: 0, total: 0 });
        expect(change).toBe("buat papan");
        expect(await prisma.ticketBoard.findUniqueOrThrow({ where: { ticket_number: ticket.number } })).toMatchObject({ created_by_id: world.budi.person.id });
    });

    test("AC3: a second create gets 409 BOARD_EXISTS, and one board with three columns stays", async () => {
        const ticket = await insertBoardTicket(world);
        await createBoard(world.budi.sub, ticket.number, world.sessions.budi);

        const error = await failure(createBoard(world.sari.sub, ticket.number, world.sessions.sari));

        expect(error).toMatchObject({ statusCode: 409, code: "BOARD_EXISTS" });
        expect(await prisma.ticketBoard.count({ where: { ticket_number: ticket.number } })).toBe(1);
        expect(await prisma.ticketBoardColumn.count({ where: { ticket_number: ticket.number } })).toBe(3);
    });

    test("any request type can have a board: a `project` ticket creates one", async () => {
        const ticket = await insertBoardTicket(world, { type: "project" });

        const { answer } = await createBoard(world.budi.sub, ticket.number, world.sessions.budi);

        expect(answer.board).not.toBeNull();
    });

    test("AC13: a `new` ticket without a PIC gives 409 BOARD_READ_ONLY and no board", async () => {
        const ticket = await insertBoardTicket(world, { assignee_id: null, status: "new" }, []);

        const error = await failure(createBoard(world.andi.sub, ticket.number, world.sessions.andi));

        expect(error).toMatchObject({ statusCode: 409, code: "BOARD_READ_ONLY" });
        expect(await prisma.ticketBoard.count({ where: { ticket_number: ticket.number } })).toBe(0);
    });

    test("AC12: a cancelled ticket that never had a PIC gives 409 BOARD_READ_ONLY", async () => {
        const ticket = await insertBoardTicket(world, { assignee_id: null, status: "cancelled" }, []);

        expect(await failure(createBoard(world.andi.sub, ticket.number, world.sessions.andi))).toMatchObject({ statusCode: 409, code: "BOARD_READ_ONLY" });
    });

    test.each(["resolved", "closed", "rejected"] as const)("AC12: a create on a %s ticket gives 409 BOARD_READ_ONLY, also when a board exists (read-only wins over BOARD_EXISTS)", async (status) => {
        const bare = await insertBoardTicket(world, { status });
        const withBoard = await insertBoardTicket(world, { status });
        await insertBoard(withBoard, world.budi);

        const first = await failure(createBoard(world.budi.sub, bare.number, world.sessions.budi));
        const second = await failure(createBoard(world.andi.sub, withBoard.number, world.sessions.andi));

        expect(first).toMatchObject({ statusCode: 409, code: "BOARD_READ_ONLY" });
        expect(second).toMatchObject({ statusCode: 409, code: "BOARD_READ_ONLY" });
        expect(await prisma.ticketBoard.count({ where: { ticket_number: bare.number } })).toBe(0);
    });

    test("AC11: a `waiting_requester` ticket accepts a board", async () => {
        const ticket = await insertBoardTicket(world, { status: "waiting_requester" });

        expect((await createBoard(world.budi.sub, ticket.number, world.sessions.budi)).answer.board).not.toBeNull();
    });
});

describe("access of a write (BR3, BR5, AC7 to AC10, AC44, AB12)", () => {
    test("AC7: Andi (read-all and assign), neither PIC nor helper, adds a card", async () => {
        const { ticket, todo } = await openBoard();

        const { answer } = await addCard(world.andi.sub, ticket.number, { column_id: todo.id, title: "Dari admin" }, world.sessions.andi);

        expect(answer.board?.columns[0]?.cards.map((card) => card.title)).toEqual(["Dari admin"]);
    });

    test("AC8, AB12: a person with read-all only gets 403 BOARD_EDIT_FORBIDDEN, and nothing changes", async () => {
        const { ticket, todo } = await openBoard();

        const error = await failure(addCard(world.viewer.sub, ticket.number, { column_id: todo.id, title: "Tidak boleh" }, world.sessions.viewer));

        expect(error).toMatchObject({ statusCode: 403, code: "BOARD_EDIT_FORBIDDEN" });
        expect(await prisma.ticketBoardCard.count({ where: { ticket_number: ticket.number } })).toBe(0);
    });

    test("a person with read-all and the work key, not on the ticket and without assign, gets 403 BOARD_EDIT_FORBIDDEN (N5)", async () => {
        const { ticket, todo } = await openBoard();

        const error = await failure(addCard(world.wanda.sub, ticket.number, { column_id: todo.id, title: "Tidak boleh" }, world.sessions.wanda));

        expect(error).toMatchObject({ statusCode: 403, code: "BOARD_EDIT_FORBIDDEN" });
    });

    test("AC9: Dodi holds the work key and is not on the ticket: 404 TICKET_NOT_FOUND, and nothing changes", async () => {
        const { ticket, todo } = await openBoard();

        const error = await failure(addCard(world.dodi.sub, ticket.number, { column_id: todo.id, title: "Tidak boleh" }, world.sessions.dodi));

        expect(error).toMatchObject({ statusCode: 404, code: "TICKET_NOT_FOUND" });
        expect(await prisma.ticketBoardCard.count({ where: { ticket_number: ticket.number } })).toBe(0);
    });

    test("AC10: Sari holds read-assigned and lost the work key: 403 on a card move, and the card stays", async () => {
        const { ticket, todo, doing } = await openBoard();
        const card = await insertCard(ticket, todo, world.budi, "Kartu", 0);
        const session = sessionOf(presetKeys({ it_staff: true }).filter((key) => key !== "ticketing:ticket:work"));

        const error = await failure(moveCard(world.sari.sub, ticket.number, card.id, { column_id: doing.id, position: 0 }, session));

        expect(error).toMatchObject({ statusCode: 403, code: "BOARD_EDIT_FORBIDDEN" });
        expect(await prisma.ticketBoardCard.findUniqueOrThrow({ where: { id: card.id } })).toMatchObject({ column_id: todo.id });
    });

    test("AC44: a person with read-own and assign but no IT read key gets 404 on an own ticket, and nothing changes", async () => {
        const { ticket, todo } = await openBoard();
        const session = sessionOf(["ticketing:ticket:read-own", "ticketing:ticket:assign"]);

        const error = await failure(addCard(world.rina.sub, ticket.number, { column_id: todo.id, title: "Tidak boleh" }, session));

        expect(error).toMatchObject({ statusCode: 404, code: "TICKET_NOT_FOUND" });
        expect(await prisma.ticketBoardCard.count({ where: { ticket_number: ticket.number } })).toBe(0);
    });

    test("AC44: a PIC with the work key and no read-assigned key gets 404", async () => {
        const { ticket, todo } = await openBoard();
        const session = sessionOf(presetKeys({ it_staff: true }).filter((key) => key !== "ticketing:ticket:read-assigned"));

        const error = await failure(addCard(world.budi.sub, ticket.number, { column_id: todo.id, title: "Tidak boleh" }, session));

        expect(error).toMatchObject({ statusCode: 404, code: "TICKET_NOT_FOUND" });
    });

    test("order of the checks: no read scope gives 404 before 403, and 403 before the window (409)", async () => {
        const { ticket, todo } = await openBoard({ status: "resolved" });
        const add = (who: "dodi" | "viewer" | "budi") =>
            failure(addCard(world[who].sub, ticket.number, { column_id: todo.id, title: "Kartu" }, world.sessions[who]));

        expect(await add("dodi")).toMatchObject({ statusCode: 404, code: "TICKET_NOT_FOUND" });
        expect(await add("viewer")).toMatchObject({ statusCode: 403, code: "BOARD_EDIT_FORBIDDEN" });
        expect(await add("budi")).toMatchObject({ statusCode: 409, code: "BOARD_READ_ONLY" });
    });

    test("a missing ticket gives 404 TICKET_NOT_FOUND on a write", async () => {
        const error = await failure(createBoard(world.andi.sub, 2_000_000_000, world.sessions.andi));

        expect(error).toMatchObject({ statusCode: 404, code: "TICKET_NOT_FOUND" });
    });

    test("every write but create gives 404 BOARD_NOT_FOUND on a ticket without a board, before any column or card lookup", async () => {
        const ticket = await insertBoardTicket(world);
        const id = crypto.randomUUID();
        const budi = world.budi.sub;
        const session = world.sessions.budi;
        const writes = [
            addColumn(budi, ticket.number, { name: "Baru" }, session),
            renameColumn(budi, ticket.number, id, { name: "Baru" }, session),
            moveColumn(budi, ticket.number, id, { position: 0 }, session),
            markColumnDone(budi, ticket.number, id, session),
            deleteColumn(budi, ticket.number, id, session),
            addCard(budi, ticket.number, { column_id: id, title: "Kartu" }, session),
            updateCard(budi, ticket.number, id, { title: "Baru" }, session),
            moveCard(budi, ticket.number, id, { column_id: id, position: 0 }, session),
            deleteCard(budi, ticket.number, id, session),
        ];

        for (const error of await Promise.all(writes.map(failure))) expect(error).toMatchObject({ statusCode: 404, code: "BOARD_NOT_FOUND" });
    });
});

describe("the window (BR6, AC11, AC12, AB9)", () => {
    test("AC11: a `waiting_requester` ticket accepts a card", async () => {
        const { ticket, todo } = await openBoard({ status: "waiting_requester" });

        const { answer } = await addCard(world.budi.sub, ticket.number, { column_id: todo.id, title: "Kartu" }, world.sessions.budi);

        expect(answer.board?.progress.total).toBe(1);
    });

    test.each(["resolved", "closed", "rejected"] as const)("AC12, AB9: a %s ticket refuses every kind of write with 409 BOARD_READ_ONLY, and nothing changes", async (status) => {
        const { ticket, todo, doing } = await openBoard({ status });
        const card = await insertCard(ticket, todo, world.budi, "Kartu lama", 0);
        const before = await boardSummary(ticket.number);

        for (const who of ["budi", "andi"] as const) {
            const sub = world[who].sub;
            const session = world.sessions[who];
            const results = await Promise.all([
                failure(addColumn(sub, ticket.number, { name: "Baru" }, session)),
                failure(renameColumn(sub, ticket.number, doing.id, { name: "Ubah nama" }, session)),
                failure(moveColumn(sub, ticket.number, doing.id, { position: 0 }, session)),
                failure(markColumnDone(sub, ticket.number, doing.id, session)),
                failure(deleteColumn(sub, ticket.number, doing.id, session)),
                failure(addCard(sub, ticket.number, { column_id: todo.id, title: "Baru" }, session)),
                failure(updateCard(sub, ticket.number, card.id, { title: "Ubah" }, session)),
                failure(moveCard(sub, ticket.number, card.id, { column_id: doing.id, position: 0 }, session)),
                failure(deleteCard(sub, ticket.number, card.id, session)),
            ]);
            for (const error of results) expect(error).toMatchObject({ statusCode: 409, code: "BOARD_READ_ONLY" });
        }
        expect(await boardSummary(ticket.number)).toEqual(before);
    });

    test("a reopen puts the ticket back to `in_progress`, so the board is editable again (flow.md → Assignment and lifecycle effects)", async () => {
        const { ticket, todo } = await openBoard({ status: "resolved" });
        await prisma.ticket.update({ where: { number: ticket.number }, data: { status: "in_progress", resolved_at: null, close_allowed_at: null } });

        const { answer } = await addCard(world.budi.sub, ticket.number, { column_id: todo.id, title: "Kartu" }, world.sessions.budi);

        expect(answer.board?.progress.total).toBe(1);
    });
});

describe("columns (BR7 to BR11)", () => {
    test("AC14: a name equal to Dikerjakan without case gives 409 BOARD_COLUMN_NAME_TAKEN; Uji coba is accepted at the end", async () => {
        const { ticket } = await openBoard();

        const taken = await failure(addColumn(world.budi.sub, ticket.number, { name: "dikerjakan" }, world.sessions.budi));
        const { answer, change } = await addColumn(world.budi.sub, ticket.number, { name: "Uji coba" }, world.sessions.budi);

        expect(taken).toMatchObject({ statusCode: 409, code: "BOARD_COLUMN_NAME_TAKEN" });
        expect(names(answer)).toEqual(["Belum mulai", "Dikerjakan", "Selesai", "Uji coba"]);
        expect(answer.board?.columns[3]).toMatchObject({ position: 3, is_done: false });
        expect(change).toBe("tambah kolom");
    });

    test("AC16: an eleventh column gives 409 BOARD_COLUMN_LIMIT, also with a name that is in use (the limit answers first)", async () => {
        const ticket = await insertBoardTicket(world);
        await insertBoard(ticket, world.budi, Array.from({ length: 10 }, (_, index) => ({ name: `Kolom ${index}`, is_done: index === 9 })));

        const fresh = await failure(addColumn(world.budi.sub, ticket.number, { name: "Kolom baru" }, world.sessions.budi));
        const used = await failure(addColumn(world.budi.sub, ticket.number, { name: "kolom 3" }, world.sessions.budi));

        expect(fresh).toMatchObject({ statusCode: 409, code: "BOARD_COLUMN_LIMIT" });
        expect(used).toMatchObject({ statusCode: 409, code: "BOARD_COLUMN_LIMIT" });
        expect(await prisma.ticketBoardColumn.count({ where: { ticket_number: ticket.number } })).toBe(10);
    });

    test("the tenth column is accepted", async () => {
        const ticket = await insertBoardTicket(world);
        await insertBoard(ticket, world.budi, Array.from({ length: 9 }, (_, index) => ({ name: `Kolom ${index}`, is_done: index === 8 })));

        const { answer } = await addColumn(world.budi.sub, ticket.number, { name: "Kolom 9" }, world.sessions.budi);

        expect(answer.board?.columns).toHaveLength(10);
    });

    test("rename: a free name changes it; a name of another column gives 409; a case change of the own name passes", async () => {
        const { ticket, todo, doing } = await openBoard();

        const renamed = await renameColumn(world.budi.sub, ticket.number, todo.id, { name: "Antrean" }, world.sessions.budi);
        const taken = await failure(renameColumn(world.budi.sub, ticket.number, todo.id, { name: "DIKERJAKAN" }, world.sessions.budi));
        const sameCase = await renameColumn(world.budi.sub, ticket.number, doing.id, { name: "DIKERJAKAN" }, world.sessions.budi);

        expect(names(renamed.answer)).toEqual(["Antrean", "Dikerjakan", "Selesai"]);
        expect(renamed.change).toBe("ubah nama kolom");
        expect(taken).toMatchObject({ statusCode: 409, code: "BOARD_COLUMN_NAME_TAKEN" });
        expect(names(sameCase.answer)).toEqual(["Antrean", "DIKERJAKAN", "Selesai"]);
    });

    test("CODE r1 B F2: the duplicate-name check follows Postgres lower() like the unique index, for an add and for a rename (ΟΣ and ος)", async () => {
        const [row] = await prisma.$queryRaw<Array<{ same: boolean }>>`SELECT lower('ΟΣ'::text) = lower('ος'::text) AS same`;
        const { ticket, todo } = await openBoard();
        const other = await openBoard();
        await addColumn(world.budi.sub, ticket.number, { name: "ΟΣ" }, world.sessions.budi);
        await addColumn(world.budi.sub, other.ticket.number, { name: "ΟΣ" }, world.sessions.budi);

        const added = await failure(addColumn(world.budi.sub, ticket.number, { name: "ος" }, world.sessions.budi));
        const renamed = await failure(renameColumn(world.budi.sub, other.ticket.number, other.todo.id, { name: "ος" }, world.sessions.budi));

        const same = row!.same;
        for (const error of [added, renamed]) {
            if (same) expect(error).toMatchObject({ statusCode: 409, code: "BOARD_COLUMN_NAME_TAKEN" });
            else expect(error).toBeNull();
        }
        expect(todo.id).toBeString();
    });

    test("AC17: moving the done mark to Uji coba leaves Uji coba as the only done column, and Selesai a normal one", async () => {
        const { ticket } = await openBoard();
        const { answer: added } = await addColumn(world.budi.sub, ticket.number, { name: "Uji coba" }, world.sessions.budi);
        const column = added.board!.columns[3]!;

        const { answer, change } = await markColumnDone(world.budi.sub, ticket.number, column.id, world.sessions.budi);

        expect(answer.board?.columns.map((item) => [item.name, item.is_done])).toEqual([
            ["Belum mulai", false], ["Dikerjakan", false], ["Selesai", false], ["Uji coba", true],
        ]);
        expect(change).toBe("pindahkan tanda kolom selesai");
    });

    test("the done mark on the done column changes nothing: the same board, no change text (flow.md → Done mark)", async () => {
        const { ticket, done } = await openBoard();
        const before = await storedBoard(ticket.number);

        const { answer, change } = await markColumnDone(world.budi.sub, ticket.number, done.id, world.sessions.budi);

        expect(change).toBeNull();
        expect(answer.board?.columns.find((column) => column.is_done)?.id).toBe(done.id);
        expect(await storedBoard(ticket.number)).toEqual(before);
    });

    test("AC18: deleting Selesai gives 409 BOARD_DONE_COLUMN, also when it holds cards (done answers before empty)", async () => {
        const { ticket, done } = await openBoard();
        const empty = await failure(deleteColumn(world.budi.sub, ticket.number, done.id, world.sessions.budi));
        await insertCard(ticket, done, world.budi, "Kartu selesai", 0);
        const full = await failure(deleteColumn(world.budi.sub, ticket.number, done.id, world.sessions.budi));

        expect(empty).toMatchObject({ statusCode: 409, code: "BOARD_DONE_COLUMN" });
        expect(full).toMatchObject({ statusCode: 409, code: "BOARD_DONE_COLUMN" });
        expect(await prisma.ticketBoardColumn.count({ where: { id: done.id } })).toBe(1);
    });

    test("AC20: a column with one card gives 409 BOARD_COLUMN_NOT_EMPTY; after the card moves away the delete succeeds and positions close up", async () => {
        const { ticket, todo, doing, done } = await openBoard();
        const card = await insertCard(ticket, doing, world.budi, "Kartu", 0);

        const refused = await failure(deleteColumn(world.budi.sub, ticket.number, doing.id, world.sessions.budi));
        await moveCard(world.budi.sub, ticket.number, card.id, { column_id: todo.id, position: 0 }, world.sessions.budi);
        const { answer, change } = await deleteColumn(world.budi.sub, ticket.number, doing.id, world.sessions.budi);

        expect(refused).toMatchObject({ statusCode: 409, code: "BOARD_COLUMN_NOT_EMPTY" });
        expect(answer.board?.columns.map((column) => [column.name, column.position])).toEqual([["Belum mulai", 0], ["Selesai", 1]]);
        expect(answer.board?.columns.find((column) => column.id === done.id)?.is_done).toBe(true);
        expect(change).toBe("hapus kolom");
    });

    test("AC22: Selesai put first gives Selesai, Belum mulai, Dikerjakan with positions 0 to 2, and Selesai stays done", async () => {
        const { ticket, done } = await openBoard();

        const { answer, change } = await moveColumn(world.budi.sub, ticket.number, done.id, { position: 0 }, world.sessions.budi);

        expect(answer.board?.columns.map((column) => [column.name, column.position, column.is_done])).toEqual([
            ["Selesai", 0, true], ["Belum mulai", 1, false], ["Dikerjakan", 2, false],
        ]);
        expect(change).toBe("geser kolom");
    });

    test("a column position past the end puts the column last", async () => {
        const { ticket, todo } = await openBoard();

        const { answer } = await moveColumn(world.budi.sub, ticket.number, todo.id, { position: 9 }, world.sessions.budi);

        expect(names(answer)).toEqual(["Dikerjakan", "Selesai", "Belum mulai"]);
        expect(answer.board?.columns.map((column) => column.position)).toEqual([0, 1, 2]);
    });

    test("a column move sets `updated_at` on the moved column only; a neighbour keeps its metadata (flow.md → Order)", async () => {
        const { ticket, todo, doing, done } = await openBoard();
        const before = new Map((await storedBoard(ticket.number)).map((column) => [column.id, column.updated_at.getTime()]));
        await Bun.sleep(25);

        await moveColumn(world.budi.sub, ticket.number, done.id, { position: 0 }, world.sessions.budi);

        const after = new Map((await storedBoard(ticket.number)).map((column) => [column.id, column.updated_at.getTime()]));
        expect(after.get(done.id)).toBeGreaterThan(before.get(done.id)!);
        expect(after.get(todo.id)).toBe(before.get(todo.id));
        expect(after.get(doing.id)).toBe(before.get(doing.id));
    });

    test("a column of another board is not found by id AND ticket number: 404 BOARD_COLUMN_NOT_FOUND on every column endpoint", async () => {
        const { ticket } = await openBoard();
        const other = await openBoard();
        const sub = world.budi.sub;
        const session = world.sessions.budi;

        const results = await Promise.all([
            failure(renameColumn(sub, ticket.number, other.todo.id, { name: "Baru" }, session)),
            failure(moveColumn(sub, ticket.number, other.todo.id, { position: 0 }, session)),
            failure(markColumnDone(sub, ticket.number, other.todo.id, session)),
            failure(deleteColumn(sub, ticket.number, other.todo.id, session)),
            failure(addCard(sub, ticket.number, { column_id: other.todo.id, title: "Kartu" }, session)),
        ]);

        for (const error of results) expect(error).toMatchObject({ statusCode: 404, code: "BOARD_COLUMN_NOT_FOUND" });
        expect(await boardSummary(other.ticket.number)).toEqual(["Belum mulai: ", "Dikerjakan: ", "Selesai*: "]);
    });
});

describe("cards (BR12 to BR15)", () => {
    test("AC23: a new card has empty notes, no target date, no card assignee, and the creator as last editor", async () => {
        const { ticket, todo } = await openBoard();

        const { answer, change } = await addCard(world.budi.sub, ticket.number, { column_id: todo.id, title: "Siapkan server staging" }, world.sessions.budi);

        const card = answer.board!.columns[0]!.cards[0]!;
        expect(card).toMatchObject({
            title: "Siapkan server staging", notes: "", target_date: null, assignee: null, is_late: false, position: 0,
            created_by: { id: world.budi.person.id }, updated_by: { id: world.budi.person.id },
        });
        expect(change).toBe("tambah kartu");
    });

    test("AC26: the board with 199 cards takes the 200th; the 201st gives 409 BOARD_CARD_LIMIT", async () => {
        const { ticket, todo, doing } = await openBoard();
        await insertCards(ticket, todo, world.budi, 100);
        await insertCards(ticket, doing, world.budi, 99);

        const { answer } = await addCard(world.sari.sub, ticket.number, { column_id: todo.id, title: "Kartu ke 200" }, world.sessions.sari);
        const error = await failure(addCard(world.sari.sub, ticket.number, { column_id: doing.id, title: "Kartu ke 201" }, world.sessions.sari));

        expect(answer.board?.progress.total).toBe(200);
        expect(error).toMatchObject({ statusCode: 409, code: "BOARD_CARD_LIMIT" });
        expect(await prisma.ticketBoardCard.count({ where: { ticket_number: ticket.number } })).toBe(200);
    });

    test("an unknown column gives 404 BOARD_COLUMN_NOT_FOUND before the card limit", async () => {
        const { ticket, todo } = await openBoard();
        await insertCards(ticket, todo, world.budi, 200);

        const error = await failure(addCard(world.budi.sub, ticket.number, { column_id: crypto.randomUUID(), title: "Kartu" }, world.sessions.budi));

        expect(error).toMatchObject({ statusCode: 404, code: "BOARD_COLUMN_NOT_FOUND" });
    });

    test("AC27: cards A, B in Belum mulai and D, E in Dikerjakan; C goes last in Belum mulai, then to the first place of Dikerjakan", async () => {
        const { ticket, todo, doing } = await openBoard();
        await insertCard(ticket, todo, world.budi, "A", 0);
        await insertCard(ticket, todo, world.budi, "B", 1);
        await insertCard(ticket, doing, world.budi, "D", 0);
        await insertCard(ticket, doing, world.budi, "E", 1);

        const { answer: added } = await addCard(world.budi.sub, ticket.number, { column_id: todo.id, title: "C" }, world.sessions.budi);
        const card = added.board!.columns[0]!.cards[2]!;
        expect(card.title).toBe("C");
        const { answer, change } = await moveCard(world.budi.sub, ticket.number, card.id, { column_id: doing.id, position: 0 }, world.sessions.budi);

        expect(await boardSummary(ticket.number)).toEqual(["Belum mulai: A, B", "Dikerjakan: C, D, E", "Selesai*: "]);
        expect(answer.board?.columns[1]?.cards.map((item) => [item.title, item.position])).toEqual([["C", 0], ["D", 1], ["E", 2]]);
        expect(answer.board?.columns[0]?.cards.map((item) => [item.title, item.position])).toEqual([["A", 0], ["B", 1]]);
        expect(change).toBe("pindahkan kartu");
    });

    test("a card moves inside its column: to the front, to the middle, and past the end puts it last", async () => {
        const { ticket, todo } = await openBoard();
        const cards = [];
        for (const [index, title] of ["A", "B", "C", "D"].entries()) cards.push(await insertCard(ticket, todo, world.budi, title, index));
        const move = (id: string, position: number) =>
            moveCard(world.budi.sub, ticket.number, id, { column_id: todo.id, position }, world.sessions.budi);

        await move(cards[3]!.id, 0);
        expect(await boardSummary(ticket.number)).toEqual(["Belum mulai: D, A, B, C", "Dikerjakan: ", "Selesai*: "]);
        await move(cards[0]!.id, 2);
        expect(await boardSummary(ticket.number)).toEqual(["Belum mulai: D, B, A, C", "Dikerjakan: ", "Selesai*: "]);
        await move(cards[3]!.id, 199);
        expect(await boardSummary(ticket.number)).toEqual(["Belum mulai: B, A, C, D", "Dikerjakan: ", "Selesai*: "]);
        expect((await storedBoard(ticket.number))[0]!.cards.map((card) => card.position)).toEqual([0, 1, 2, 3]);
    });

    test("a card move gives the moved card `updated_at` and the editor as `updated_by`; a neighbour keeps its metadata (BR21)", async () => {
        const { ticket, todo, doing } = await openBoard();
        const moved = await insertCard(ticket, todo, world.budi, "Dipindah", 0);
        const neighbour = await insertCard(ticket, todo, world.budi, "Tetangga", 1);
        const target = await insertCard(ticket, doing, world.budi, "Di tujuan", 0);
        await Bun.sleep(25);

        await moveCard(world.sari.sub, ticket.number, moved.id, { column_id: doing.id, position: 0 }, world.sessions.sari);

        const rows = new Map((await prisma.ticketBoardCard.findMany({ where: { ticket_number: ticket.number } })).map((card) => [card.id, card]));
        expect(rows.get(moved.id)!.updated_by_id).toBe(world.sari.person.id);
        expect(rows.get(moved.id)!.updated_at.getTime()).toBeGreaterThan(moved.updated_at.getTime());
        expect(rows.get(neighbour.id)).toMatchObject({ updated_by_id: world.budi.person.id, position: 0 });
        expect(rows.get(neighbour.id)!.updated_at.getTime()).toBe(neighbour.updated_at.getTime());
        expect(rows.get(target.id)).toMatchObject({ updated_by_id: world.budi.person.id, position: 1 });
        expect(rows.get(target.id)!.updated_at.getTime()).toBe(target.updated_at.getTime());
    });

    test("a card moved into a column that was full closes the gap in the source column", async () => {
        const { ticket, todo, done } = await openBoard();
        const [a, b, c] = [await insertCard(ticket, todo, world.budi, "A", 0), await insertCard(ticket, todo, world.budi, "B", 1), await insertCard(ticket, todo, world.budi, "C", 2)];

        await moveCard(world.budi.sub, ticket.number, b.id, { column_id: done.id, position: 0 }, world.sessions.budi);

        expect(await boardSummary(ticket.number)).toEqual(["Belum mulai: A, C", "Dikerjakan: ", "Selesai*: B"]);
        const rows = await prisma.ticketBoardCard.findMany({ where: { id: { in: [a.id, c.id] } }, orderBy: { position: "asc" } });
        expect(rows.map((row) => row.position)).toEqual([0, 1]);
    });

    test("AC28, AB3: a card moved to a column of another board gives 404 BOARD_COLUMN_NOT_FOUND, and the card stays; a card of another board gives 404 BOARD_CARD_NOT_FOUND", async () => {
        const { ticket, todo } = await openBoard();
        const other = await openBoard();
        const card = await insertCard(ticket, todo, world.budi, "A", 0);
        const foreign = await insertCard(other.ticket, other.todo, world.budi, "Asing", 0);

        const column = await failure(moveCard(world.budi.sub, ticket.number, card.id, { column_id: other.todo.id, position: 0 }, world.sessions.budi));
        const cardError = await failure(moveCard(world.budi.sub, ticket.number, foreign.id, { column_id: todo.id, position: 0 }, world.sessions.budi));
        const update = await failure(updateCard(world.budi.sub, ticket.number, foreign.id, { title: "Ubah" }, world.sessions.budi));
        const remove = await failure(deleteCard(world.budi.sub, ticket.number, foreign.id, world.sessions.budi));

        expect(column).toMatchObject({ statusCode: 404, code: "BOARD_COLUMN_NOT_FOUND" });
        expect(cardError).toMatchObject({ statusCode: 404, code: "BOARD_CARD_NOT_FOUND" });
        expect(update).toMatchObject({ statusCode: 404, code: "BOARD_CARD_NOT_FOUND" });
        expect(remove).toMatchObject({ statusCode: 404, code: "BOARD_CARD_NOT_FOUND" });
        expect(await prisma.ticketBoardCard.findUniqueOrThrow({ where: { id: card.id } })).toMatchObject({ column_id: todo.id });
        expect(await prisma.ticketBoardCard.findUniqueOrThrow({ where: { id: foreign.id } })).toMatchObject({ column_id: other.todo.id, title: "Asing" });
    });

    test("AC29: Budi sets the card assignee to Sari (a helper); the PIC and `null` also pass", async () => {
        const { ticket, todo } = await openBoard();
        const card = await insertCard(ticket, todo, world.budi, "A", 0);
        const set = (assignee_id: string | null) => updateCard(world.budi.sub, ticket.number, card.id, { assignee_id }, world.sessions.budi);

        const helper = await set(world.sari.person.id);
        const pic = await set(world.budi.person.id);
        const cleared = await set(null);

        expect(helper.answer.board?.columns[0]?.cards[0]?.assignee).toEqual({ id: world.sari.person.id, name: "Sari", is_member: true });
        expect(pic.answer.board?.columns[0]?.cards[0]?.assignee).toEqual({ id: world.budi.person.id, name: "Budi", is_member: true });
        expect(cleared.answer.board?.columns[0]?.cards[0]?.assignee).toBeNull();
        expect(helper.change).toBe("ubah kartu");
    });

    test("AC30, AB4: Dodi (not on the ticket) as card assignee gives 422 BOARD_CARD_ASSIGNEE_INVALID, and the card keeps its assignee", async () => {
        const { ticket, todo } = await openBoard();
        const card = await insertCard(ticket, todo, world.budi, "A", 0, { assignee: world.sari });

        const error = await failure(updateCard(world.budi.sub, ticket.number, card.id, { title: "Baru", assignee_id: world.dodi.person.id }, world.sessions.budi));

        expect(error).toMatchObject({ statusCode: 422, code: "BOARD_CARD_ASSIGNEE_INVALID" });
        expect(await prisma.ticketBoardCard.findUniqueOrThrow({ where: { id: card.id } })).toMatchObject({ assignee_id: world.sari.person.id, title: "A" });
    });

    test("an id that names no person and the Requester also give 422 BOARD_CARD_ASSIGNEE_INVALID, not a server error", async () => {
        const { ticket, todo } = await openBoard();
        const card = await insertCard(ticket, todo, world.budi, "A", 0);

        const missing = await failure(updateCard(world.budi.sub, ticket.number, card.id, { assignee_id: crypto.randomUUID() }, world.sessions.budi));
        const requester = await failure(updateCard(world.budi.sub, ticket.number, card.id, { assignee_id: world.rina.person.id }, world.sessions.budi));

        expect(missing).toMatchObject({ statusCode: 422, code: "BOARD_CARD_ASSIGNEE_INVALID" });
        expect(requester).toMatchObject({ statusCode: 422, code: "BOARD_CARD_ASSIGNEE_INVALID" });
    });

    test("AC31 write part: Andi removes Sari as helper; a title edit that keeps Sari passes, and a new non-member still fails", async () => {
        const { ticket, todo } = await openBoard();
        const card = await insertCard(ticket, todo, world.budi, "A", 0, { assignee: world.sari });
        await prisma.ticketHelper.deleteMany({ where: { ticket_number: ticket.number, person_id: world.sari.person.id } });

        const kept = await updateCard(world.budi.sub, ticket.number, card.id, { title: "A baru", assignee_id: world.sari.person.id }, world.sessions.budi);
        const titleOnly = await updateCard(world.budi.sub, ticket.number, card.id, { notes: "Catatan" }, world.sessions.budi);
        const other = await failure(updateCard(world.budi.sub, ticket.number, card.id, { assignee_id: world.dodi.person.id }, world.sessions.budi));

        expect(kept.answer.board?.columns[0]?.cards[0]).toMatchObject({ title: "A baru", assignee: { name: "Sari", is_member: false } });
        expect(titleOnly.answer.board?.columns[0]?.cards[0]).toMatchObject({ notes: "Catatan", assignee: { name: "Sari", is_member: false } });
        expect(other).toMatchObject({ statusCode: 422, code: "BOARD_CARD_ASSIGNEE_INVALID" });
    });

    test("the target date `2026-12-24` is stored and answered as the same day; `null` clears it", async () => {
        const { ticket, todo } = await openBoard();
        const card = await insertCard(ticket, todo, world.budi, "A", 0);

        const set = await updateCard(world.budi.sub, ticket.number, card.id, { target_date: "2026-12-24" }, world.sessions.budi);
        const stored = await prisma.ticketBoardCard.findUniqueOrThrow({ where: { id: card.id } });
        const cleared = await updateCard(world.budi.sub, ticket.number, card.id, { target_date: null }, world.sessions.budi);

        expect(set.answer.board?.columns[0]?.cards[0]?.target_date).toBe("2026-12-24");
        expect(stored.target_date?.toISOString()).toBe("2026-12-24T00:00:00.000Z");
        expect(cleared.answer.board?.columns[0]?.cards[0]?.target_date).toBeNull();
    });

    test("a change keeps the fields that the request does not name, and sets the last editor", async () => {
        const { ticket, todo } = await openBoard();
        const card = await insertCard(ticket, todo, world.budi, "Judul", 0, { notes: "Catatan", target_date: "2026-12-30", assignee: world.sari });

        const { answer } = await updateCard(world.sari.sub, ticket.number, card.id, { title: "Judul baru" }, world.sessions.sari);

        expect(answer.board?.columns[0]?.cards[0]).toMatchObject({
            title: "Judul baru", notes: "Catatan", target_date: "2026-12-30", assignee: { name: "Sari" },
            created_by: { id: world.budi.person.id }, updated_by: { id: world.sari.person.id },
        });
    });

    test("AC38: a card keeps its creator; after Sari edits it, Sari is the last editor", async () => {
        const { ticket, todo } = await openBoard();
        const { answer: added } = await addCard(world.budi.sub, ticket.number, { column_id: todo.id, title: "Kartu" }, world.sessions.budi);
        const card = added.board!.columns[0]!.cards[0]!;

        const { answer } = await updateCard(world.sari.sub, ticket.number, card.id, { title: "Kartu 2" }, world.sessions.sari);

        expect(answer.board?.columns[0]?.cards[0]).toMatchObject({ created_by: { name: "Budi" }, updated_by: { name: "Sari" } });
    });

    test("AC38: a card delete returns the change text with the card title, and closes the gap", async () => {
        const { ticket, todo } = await openBoard();
        const first = await insertCard(ticket, todo, world.budi, "Siapkan server staging", 0);
        await insertCard(ticket, todo, world.budi, "Kartu lain", 1);

        const { answer, change } = await deleteCard(world.budi.sub, ticket.number, first.id, world.sessions.budi);

        expect(change).toBe('hapus kartu "Siapkan server staging"');
        expect(answer.board?.columns[0]?.cards.map((card) => [card.title, card.position])).toEqual([["Kartu lain", 0]]);
        expect(await prisma.ticketBoardCard.count({ where: { id: first.id } })).toBe(0);
    });
});

describe("a board write never touches the ticket (BR20, BR24, AC37, AC41)", () => {
    test("AC37: version, `updated_at`, and the change count of TKT-1 stay; a resolve with the old version then succeeds", async () => {
        const { ticket, todo, doing } = await openBoard();
        const before = await prisma.ticket.findUniqueOrThrow({ where: { number: ticket.number } });
        const changesBefore = await prisma.ticketChange.count({ where: { ticket_number: ticket.number } });
        const { answer } = await addCard(world.budi.sub, ticket.number, { column_id: todo.id, title: "Kartu" }, world.sessions.budi);
        const card = answer.board!.columns[0]!.cards[0]!;
        await moveCard(world.budi.sub, ticket.number, card.id, { column_id: doing.id, position: 0 }, world.sessions.budi);
        await updateCard(world.budi.sub, ticket.number, card.id, { title: "Kartu 2", assignee_id: world.sari.person.id }, world.sessions.budi);
        await deleteCard(world.budi.sub, ticket.number, card.id, world.sessions.budi);
        await addColumn(world.budi.sub, ticket.number, { name: "Uji coba" }, world.sessions.budi);

        const after = await prisma.ticket.findUniqueOrThrow({ where: { number: ticket.number } });

        expect(after.version).toBe(before.version);
        expect(after.updated_at.getTime()).toBe(before.updated_at.getTime());
        expect(await prisma.ticketChange.count({ where: { ticket_number: ticket.number } })).toBe(changesBefore);
        const resolved = await resolveTicket(
            world.budi.sub, ticket.number, { body: "Sudah selesai", version: before.version, idempotency_key: crypto.randomUUID() }, [], world.sessions.budi,
        );
        expect(resolved.status).toBe("resolved");
    });

    test("AC41: adding a card and setting a card assignee create no notification for anyone", async () => {
        const { ticket, todo } = await openBoard();

        const { answer } = await addCard(world.budi.sub, ticket.number, { column_id: todo.id, title: "Kartu" }, world.sessions.budi);
        await updateCard(world.budi.sub, ticket.number, answer.board!.columns[0]!.cards[0]!.id, { assignee_id: world.sari.person.id }, world.sessions.budi);

        expect(await prisma.notification.count({ where: { ticket_number: ticket.number } })).toBe(0);
    });

    test("the lock on the ticket row is a share lock: a write leaves the ticket row as it was and takes no ticket update", async () => {
        const { ticket, todo } = await openBoard();
        const [before] = await prisma.$queryRaw<Array<{ xmin: string }>>`SELECT xmin::text FROM tickets WHERE number = ${ticket.number}`;

        await addCard(world.budi.sub, ticket.number, { column_id: todo.id, title: "Kartu" }, world.sessions.budi);

        const [after] = await prisma.$queryRaw<Array<{ xmin: string }>>`SELECT xmin::text FROM tickets WHERE number = ${ticket.number}`;
        expect(after!.xmin).toBe(before!.xmin);
    });
});
