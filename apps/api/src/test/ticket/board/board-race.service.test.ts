import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import prisma from "../../../config/prisma.js";
import { addCard, addColumn, createBoard, deleteColumn, markColumnDone, moveCard, updateCard } from "../../../modules/application/ticket/board/board.service.js";
import { raceOnHeldLock } from "../ticket.fixture.js";
import {
    boardSummary, cleanupBoards, createBoardWorld, insertBoard, insertBoardTicket, insertCard, insertCards, raceInOrder, raceOnBoardLock, type BoardWorld,
} from "./board.fixture.js";

// T9: the races of the board (AC3, AC16, AC19, AC21, AC39, AB5, AB6, AB7). The test holds a lock, starts every call, waits until the calls wait,
// and releases (N2, L036, L042). A lock or a constraint that is missing makes a test fail. Prefix `tbc-`.
const PREFIX = "tbc-";

let world: BoardWorld;

beforeEach(async () => {
    world = await createBoardWorld(PREFIX);
});
afterEach(async () => {
    await cleanupBoards(PREFIX);
});

const fulfilled = (results: PromiseSettledResult<unknown>[]) => results.filter((result) => result.status === "fulfilled");
const rejections = (results: PromiseSettledResult<unknown>[]) =>
    results.flatMap((result) => (result.status === "rejected" ? [result.reason as { statusCode: number; code: string }] : []));

describe("races on the board lock", () => {
    test("AC3: two creates that start together make one board with three columns; the other gets 409 BOARD_EXISTS", async () => {
        const ticket = await insertBoardTicket(world);

        // Hold the ticket row `FOR UPDATE`: both creates wait at the ticket lock, then run together (the board row does not exist yet).
        const results = await raceOnHeldLock(ticket.number, 2, () => [
            createBoard(world.budi.sub, ticket.number, world.sessions.budi),
            createBoard(world.sari.sub, ticket.number, world.sessions.sari),
        ]);

        expect(fulfilled(results)).toHaveLength(1);
        expect(rejections(results)).toMatchObject([{ statusCode: 409, code: "BOARD_EXISTS" }]);
        expect(await prisma.ticketBoard.count({ where: { ticket_number: ticket.number } })).toBe(1);
        expect(await prisma.ticketBoardColumn.count({ where: { ticket_number: ticket.number } })).toBe(3);
    });

    test("AC16: two column adds at 9 columns end with 10 columns; the refused one gets 409 BOARD_COLUMN_LIMIT", async () => {
        const ticket = await insertBoardTicket(world);
        await insertBoard(ticket, world.budi, Array.from({ length: 9 }, (_, index) => ({ name: `Kolom ${index}`, is_done: index === 8 })));

        const results = await raceOnBoardLock(ticket.number, 2, () => [
            addColumn(world.budi.sub, ticket.number, { name: "Satu" }, world.sessions.budi),
            addColumn(world.sari.sub, ticket.number, { name: "Dua" }, world.sessions.sari),
        ]);

        expect(fulfilled(results)).toHaveLength(1);
        expect(rejections(results)).toMatchObject([{ statusCode: 409, code: "BOARD_COLUMN_LIMIT" }]);
        expect(await prisma.ticketBoardColumn.count({ where: { ticket_number: ticket.number } })).toBe(10);
    });

    test("two adds of the same column name end with one column of that name; the other gets 409 BOARD_COLUMN_NAME_TAKEN", async () => {
        const ticket = await insertBoardTicket(world);
        await insertBoard(ticket, world.budi);

        const results = await raceOnBoardLock(ticket.number, 2, () => [
            addColumn(world.budi.sub, ticket.number, { name: "Uji coba" }, world.sessions.budi),
            addColumn(world.sari.sub, ticket.number, { name: "uji COBA" }, world.sessions.sari),
        ]);

        expect(fulfilled(results)).toHaveLength(1);
        expect(rejections(results)).toMatchObject([{ statusCode: 409, code: "BOARD_COLUMN_NAME_TAKEN" }]);
    });

    test("AC19, AB7: two done-mark moves to two different columns both succeed in turn, and the board ends with exactly one done column", async () => {
        const ticket = await insertBoardTicket(world);
        const [, doing, done] = await insertBoard(ticket, world.budi);
        const [todo] = (await prisma.ticketBoardColumn.findMany({ where: { ticket_number: ticket.number }, orderBy: { position: "asc" } }));

        const results = await raceInOrder(ticket.number, [
            () => markColumnDone(world.budi.sub, ticket.number, doing!.id, world.sessions.budi),
            () => markColumnDone(world.sari.sub, ticket.number, todo!.id, world.sessions.sari),
        ]);

        expect(fulfilled(results)).toHaveLength(2);
        const doneColumns = await prisma.ticketBoardColumn.findMany({ where: { ticket_number: ticket.number, is_done: true } });
        expect(doneColumns.map((column) => column.id)).toEqual([todo!.id]);
        expect(doneColumns.map((column) => column.id)).not.toContain(done!.id);
    });

    test("AC21, AB6: a delete of an empty column that commits first makes the move into it fail with 404; no card is left without a column", async () => {
        const ticket = await insertBoardTicket(world);
        const [todo] = await insertBoard(ticket, world.budi);
        const { answer } = await addColumn(world.budi.sub, ticket.number, { name: "Uji coba" }, world.sessions.budi);
        const target = answer.board!.columns[3]!;
        const card = await insertCard(ticket, todo!, world.budi, "Kartu", 0);

        const results = await raceInOrder(ticket.number, [
            () => deleteColumn(world.budi.sub, ticket.number, target.id, world.sessions.budi),
            () => moveCard(world.sari.sub, ticket.number, card.id, { column_id: target.id, position: 0 }, world.sessions.sari),
        ]);

        expect(results[0]?.status).toBe("fulfilled");
        expect(rejections(results)).toMatchObject([{ statusCode: 404, code: "BOARD_COLUMN_NOT_FOUND" }]);
        expect(await prisma.ticketBoardColumn.count({ where: { id: target.id } })).toBe(0);
        expect(await prisma.ticketBoardCard.findUniqueOrThrow({ where: { id: card.id } })).toMatchObject({ column_id: todo!.id });
    });

    test("AC21, AB6: a move into the column that commits first makes the delete fail with 409 BOARD_COLUMN_NOT_EMPTY; the card is in the column", async () => {
        const ticket = await insertBoardTicket(world);
        const [todo] = await insertBoard(ticket, world.budi);
        const { answer } = await addColumn(world.budi.sub, ticket.number, { name: "Uji coba" }, world.sessions.budi);
        const target = answer.board!.columns[3]!;
        const card = await insertCard(ticket, todo!, world.budi, "Kartu", 0);

        const results = await raceInOrder(ticket.number, [
            () => moveCard(world.sari.sub, ticket.number, card.id, { column_id: target.id, position: 0 }, world.sessions.sari),
            () => deleteColumn(world.budi.sub, ticket.number, target.id, world.sessions.budi),
        ]);

        expect(results[0]?.status).toBe("fulfilled");
        expect(rejections(results)).toMatchObject([{ statusCode: 409, code: "BOARD_COLUMN_NOT_EMPTY" }]);
        expect(await prisma.ticketBoardCard.findUniqueOrThrow({ where: { id: card.id } })).toMatchObject({ column_id: target.id });
    });

    test("AC21: whatever order the two calls take, no card ends without a column", async () => {
        const ticket = await insertBoardTicket(world);
        const [todo] = await insertBoard(ticket, world.budi);
        const { answer } = await addColumn(world.budi.sub, ticket.number, { name: "Uji coba" }, world.sessions.budi);
        const target = answer.board!.columns[3]!;
        const card = await insertCard(ticket, todo!, world.budi, "Kartu", 0);

        const results = await raceOnBoardLock(ticket.number, 2, () => [
            deleteColumn(world.budi.sub, ticket.number, target.id, world.sessions.budi),
            moveCard(world.sari.sub, ticket.number, card.id, { column_id: target.id, position: 0 }, world.sessions.sari),
        ]);

        expect(fulfilled(results)).toHaveLength(1);
        const stored = await prisma.ticketBoardCard.findUniqueOrThrow({ where: { id: card.id } });
        expect(await prisma.ticketBoardColumn.count({ where: { id: stored.column_id } })).toBe(1);
    });

    test("AC39: Budi and Sari change one title; the change of Sari commits after the change of Budi, so both succeed and the card holds the title of Sari", async () => {
        const ticket = await insertBoardTicket(world);
        const [todo] = await insertBoard(ticket, world.budi);
        const card = await insertCard(ticket, todo!, world.budi, "Awal", 0);

        const results = await raceInOrder(ticket.number, [
            () => updateCard(world.budi.sub, ticket.number, card.id, { title: "Judul Budi" }, world.sessions.budi),
            () => updateCard(world.sari.sub, ticket.number, card.id, { title: "Judul Sari" }, world.sessions.sari),
        ]);

        expect(fulfilled(results)).toHaveLength(2);
        expect(await prisma.ticketBoardCard.findUniqueOrThrow({ where: { id: card.id } })).toMatchObject({ title: "Judul Sari", updated_by_id: world.sari.person.id });
    });

    test("AC39: with the order reversed, the later commit is the change of Budi", async () => {
        const ticket = await insertBoardTicket(world);
        const [todo] = await insertBoard(ticket, world.budi);
        const card = await insertCard(ticket, todo!, world.budi, "Awal", 0);

        await raceInOrder(ticket.number, [
            () => updateCard(world.sari.sub, ticket.number, card.id, { title: "Judul Sari" }, world.sessions.sari),
            () => updateCard(world.budi.sub, ticket.number, card.id, { title: "Judul Budi" }, world.sessions.budi),
        ]);

        expect(await prisma.ticketBoardCard.findUniqueOrThrow({ where: { id: card.id } })).toMatchObject({ title: "Judul Budi", updated_by_id: world.budi.person.id });
    });

    test("AC26, AB5: 20 parallel card creates at 199 cards end with 200 cards; one succeeds and 19 get 409 BOARD_CARD_LIMIT", async () => {
        const ticket = await insertBoardTicket(world);
        const [todo, doing] = await insertBoard(ticket, world.budi);
        await insertCards(ticket, todo!, world.budi, 100);
        await insertCards(ticket, doing!, world.budi, 99);

        const results = await raceOnBoardLock(ticket.number, 8, () =>
            Array.from({ length: 20 }, (_, index) =>
                addCard(world.budi.sub, ticket.number, { column_id: index % 2 === 0 ? todo!.id : doing!.id, title: `Kartu paralel ${index}` }, world.sessions.budi)));

        expect(fulfilled(results)).toHaveLength(1);
        const refused = rejections(results);
        expect(refused).toHaveLength(19);
        for (const error of refused) expect(error).toMatchObject({ statusCode: 409, code: "BOARD_CARD_LIMIT" });
        expect(await prisma.ticketBoardCard.count({ where: { ticket_number: ticket.number } })).toBe(200);
    });

    test("parallel card creates in one column get distinct positions 0 to n-1", async () => {
        const ticket = await insertBoardTicket(world);
        const [todo] = await insertBoard(ticket, world.budi);

        await raceOnBoardLock(ticket.number, 5, () =>
            Array.from({ length: 5 }, (_, index) => addCard(world.budi.sub, ticket.number, { column_id: todo!.id, title: `K${index}` }, world.sessions.budi)));

        const positions = (await prisma.ticketBoardCard.findMany({ where: { ticket_number: ticket.number } })).map((card) => card.position).sort();
        expect(positions).toEqual([0, 1, 2, 3, 4]);
        expect(await boardSummary(ticket.number)).toHaveLength(3);
    });
});
