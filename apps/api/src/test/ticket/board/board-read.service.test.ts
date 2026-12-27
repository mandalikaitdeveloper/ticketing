import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import prisma from "../../../config/prisma.js";
import { ResponseTicketBoardSchema } from "../../../modules/application/ticket/board/board.schema.js";
import { getBoard } from "../../../modules/application/ticket/board/board.service.js";
import { presetKeys, sessionOf } from "../ticket.fixture.js";
import {
    cleanupBoards, createBoardWorld, failure, insertBoard, insertBoardTicket, insertCard, insertCards, type BoardWorld,
} from "./board.fixture.js";

// T8: the read and the access of `GET /board` (AC1, AC4, AC5, AC31 read part, AC32, AC33 board part, AC34, AC42, AC43, AB2).
// Prefix `tbr-`. Today is 2026-12-25 in Asia/Jakarta unless a test passes another instant (README → Acceptance criteria).
const PREFIX = "tbr-";
const TODAY = new Date("2026-12-25T03:00:00.000Z");

let world: BoardWorld;

beforeEach(async () => {
    world = await createBoardWorld(PREFIX);
});
afterEach(async () => {
    await cleanupBoards(PREFIX);
});

describe("getBoard: the answer", () => {
    test("AC1: a ticket without a board answers `board` null, and the PIC can edit (the screen offers Buat papan)", async () => {
        const ticket = await insertBoardTicket(world);

        const answer = await getBoard(world.budi.sub, ticket.number, world.sessions.budi, TODAY);

        expect(ResponseTicketBoardSchema.safeParse(answer).success).toBe(true);
        expect(answer).toEqual({ can_edit: true, board: null });
    });

    test("AC4: Andi (read-all), Budi (PIC), and Sari (helper) each get the board with its columns in order", async () => {
        const ticket = await insertBoardTicket(world);
        await insertBoard(ticket, world.budi);

        for (const who of ["andi", "budi", "sari"] as const) {
            const answer = await getBoard(world[who].sub, ticket.number, world.sessions[who], TODAY);

            expect(ResponseTicketBoardSchema.safeParse(answer).success).toBe(true);
            expect(answer.board?.columns.map((column) => [column.name, column.position, column.is_done])).toEqual([
                ["Belum mulai", 0, false], ["Dikerjakan", 1, false], ["Selesai", 2, true],
            ]);
        }
    });

    test("a card answers its fields, its card assignee with the member mark, its creator, its last editor, and its dates", async () => {
        const ticket = await insertBoardTicket(world);
        const [todo] = await insertBoard(ticket, world.budi);
        await insertCard(ticket, todo!, world.budi, "Siapkan server staging", 0, {
            notes: "Pasang Ubuntu", target_date: "2026-12-30", assignee: world.sari, updater: world.andi,
        });

        const answer = await getBoard(world.budi.sub, ticket.number, world.sessions.budi, TODAY);

        const card = answer.board!.columns[0]!.cards[0]!;
        expect(card).toMatchObject({
            title: "Siapkan server staging", notes: "Pasang Ubuntu", target_date: "2026-12-30", is_late: false, position: 0,
            assignee: { id: world.sari.person.id, name: "Sari", is_member: true },
            created_by: { id: world.budi.person.id, name: "Budi" },
            updated_by: { id: world.andi.person.id, name: "Andi" },
        });
        expect(card.created_at).toBeInstanceOf(Date);
        expect(card.updated_at).toBeInstanceOf(Date);
        expect(answer.board!.created_at).toBeInstanceOf(Date);
    });

    test("a card without a date and without an assignee answers null for both", async () => {
        const ticket = await insertBoardTicket(world);
        const [todo] = await insertBoard(ticket, world.budi);
        await insertCard(ticket, todo!, world.budi, "Tanpa tanggal", 0);

        const card = (await getBoard(world.budi.sub, ticket.number, world.sessions.budi, TODAY)).board!.columns[0]!.cards[0]!;

        expect(card.target_date).toBeNull();
        expect(card.assignee).toBeNull();
        expect(card.is_late).toBe(false);
    });

    test("the target date `2026-12-24` comes back as the same string, with no day shift", async () => {
        const ticket = await insertBoardTicket(world);
        const [todo] = await insertBoard(ticket, world.budi);
        await insertCard(ticket, todo!, world.budi, "Tanggal", 0, { target_date: "2026-12-24" });

        const card = (await getBoard(world.budi.sub, ticket.number, world.sessions.budi, TODAY)).board!.columns[0]!.cards[0]!;

        expect(card.target_date).toBe("2026-12-24");
    });
});

describe("getBoard: access (BR3, AB2)", () => {
    test("AC5, AB2: Dodi holds the read-assigned key and is not on the ticket: 404 TICKET_NOT_FOUND, as for a missing ticket", async () => {
        const ticket = await insertBoardTicket(world);
        await insertBoard(ticket, world.budi);

        const denied = await failure(getBoard(world.dodi.sub, ticket.number, world.sessions.dodi, TODAY));
        const missing = await failure(getBoard(world.dodi.sub, 2_000_000_000, world.sessions.dodi, TODAY));

        expect(denied).toMatchObject({ statusCode: 404, code: "TICKET_NOT_FOUND" });
        expect(missing).toMatchObject({ statusCode: 404, code: "TICKET_NOT_FOUND" });
        expect((denied as Error).message).toBe((missing as Error).message);
    });

    test("a Requester with only the read-own key gets 404: the board family never covers own rows", async () => {
        const ticket = await insertBoardTicket(world);
        await insertBoard(ticket, world.budi);

        const error = await failure(getBoard(world.rina.sub, ticket.number, world.sessions.rina, TODAY));

        expect(error).toMatchObject({ statusCode: 404, code: "TICKET_NOT_FOUND" });
    });

    test("a PIC who holds the work key but not the read-assigned key gets 404 (AC44, read part)", async () => {
        const ticket = await insertBoardTicket(world);
        const session = sessionOf([...presetKeys({ it_staff: true }).filter((key) => key !== "ticketing:ticket:read-assigned")]);

        const error = await failure(getBoard(world.budi.sub, ticket.number, session, TODAY));

        expect(error).toMatchObject({ statusCode: 404, code: "TICKET_NOT_FOUND" });
    });

    test("a ticket number above the Postgres int maximum answers 404 TICKET_NOT_FOUND", async () => {
        const error = await failure(getBoard(world.andi.sub, 2_147_483_648, world.sessions.andi, TODAY));

        expect(error).toMatchObject({ statusCode: 404, code: "TICKET_NOT_FOUND" });
    });

    test("a session without a person row gets 403", async () => {
        const ticket = await insertBoardTicket(world);

        const error = await failure(getBoard("tbr-no-such-sub", ticket.number, world.sessions.andi, TODAY));

        expect(error).toMatchObject({ statusCode: 403 });
    });

    test("the is_system bypass reads every board: it passes the non-actor key read-all", async () => {
        const ticket = await insertBoardTicket(world);
        await insertBoard(ticket, world.budi);

        const answer = await getBoard(world.andi.sub, ticket.number, sessionOf([], true), TODAY);

        expect(answer.board).not.toBeNull();
        expect(answer.can_edit).toBe(true);
    });
});

describe("getBoard: can_edit follows the boardEdit family and the window (BR5, BR6)", () => {
    test("Andi (assign) and Budi (work, PIC) and Sari (work, helper) can edit an open ticket", async () => {
        const ticket = await insertBoardTicket(world);

        for (const who of ["andi", "budi", "sari"] as const) {
            expect((await getBoard(world[who].sub, ticket.number, world.sessions[who], TODAY)).can_edit).toBe(true);
        }
    });

    test("a reader with read-all and no assign or work key reads but cannot edit (AB12)", async () => {
        const ticket = await insertBoardTicket(world);

        const answer = await getBoard(world.viewer.sub, ticket.number, world.sessions.viewer, TODAY);

        expect(answer.can_edit).toBe(false);
    });

    test("a person with read-all and the work key who is not on the ticket reads but cannot edit", async () => {
        const ticket = await insertBoardTicket(world);

        expect((await getBoard(world.wanda.sub, ticket.number, world.sessions.wanda, TODAY)).can_edit).toBe(false);
    });

    test("Sari who lost the work key reads the board and cannot edit (AC10 read part)", async () => {
        const ticket = await insertBoardTicket(world);
        const session = sessionOf(presetKeys({ it_staff: true }).filter((key) => key !== "ticketing:ticket:work"));

        expect((await getBoard(world.sari.sub, ticket.number, session, TODAY)).can_edit).toBe(false);
    });

    test.each(["new", "in_progress", "waiting_requester"] as const)("AC11: the status %s with a PIC keeps the window open", async (status) => {
        const ticket = await insertBoardTicket(world, { status });

        expect((await getBoard(world.budi.sub, ticket.number, world.sessions.budi, TODAY)).can_edit).toBe(true);
    });

    test.each(["resolved", "closed", "rejected"] as const)("AC12, AC42: the status %s loads the board and closes the window", async (status) => {
        const ticket = await insertBoardTicket(world, { status });
        const [todo] = await insertBoard(ticket, world.budi);
        await insertCard(ticket, todo!, world.budi, "Kartu lama", 0);

        for (const who of ["budi", "andi"] as const) {
            const answer = await getBoard(world[who].sub, ticket.number, world.sessions[who], TODAY);

            expect(answer.can_edit).toBe(false);
            expect(answer.board!.columns[0]!.cards.map((card) => card.title)).toEqual(["Kartu lama"]);
        }
    });

    test("AC13: a `new` ticket without a PIC closes the window for the admin", async () => {
        const ticket = await insertBoardTicket(world, { assignee_id: null, status: "new" }, []);

        expect((await getBoard(world.andi.sub, ticket.number, world.sessions.andi, TODAY)).can_edit).toBe(false);
    });

    test("AC12: a cancelled ticket that never had a PIC closes the window", async () => {
        const ticket = await insertBoardTicket(world, { assignee_id: null, status: "cancelled" }, []);

        expect((await getBoard(world.andi.sub, ticket.number, world.sessions.andi, TODAY)).can_edit).toBe(false);
    });
});

describe("getBoard: marks and progress", () => {
    test("AC32: a card dated 2026-12-24 in Dikerjakan is late, and a card dated 2026-12-25 is not (today in Asia/Jakarta)", async () => {
        const ticket = await insertBoardTicket(world);
        const [, doing] = await insertBoard(ticket, world.budi);
        await insertCard(ticket, doing!, world.budi, "A", 0, { target_date: "2026-12-24" });
        await insertCard(ticket, doing!, world.budi, "B", 1, { target_date: "2026-12-25" });
        await insertCard(ticket, doing!, world.budi, "C", 2);

        const cards = (await getBoard(world.budi.sub, ticket.number, world.sessions.budi, TODAY)).board!.columns[1]!.cards;

        expect(cards.map((card) => [card.title, card.is_late])).toEqual([["A", true], ["B", false], ["C", false]]);
    });

    test("AC32: today follows Asia/Jakarta, not UTC: 00:30 on 2026-12-25 in Jakarta is still 2026-12-24 in UTC", async () => {
        const ticket = await insertBoardTicket(world);
        const [, doing] = await insertBoard(ticket, world.budi);
        await insertCard(ticket, doing!, world.budi, "A", 0, { target_date: "2026-12-24" });
        const justAfterMidnight = new Date("2026-12-24T17:30:00.000Z");
        const justBeforeMidnight = new Date("2026-12-24T16:59:00.000Z");

        const after = (await getBoard(world.budi.sub, ticket.number, world.sessions.budi, justAfterMidnight)).board!.columns[1]!.cards[0]!;
        const before = (await getBoard(world.budi.sub, ticket.number, world.sessions.budi, justBeforeMidnight)).board!.columns[1]!.cards[0]!;

        expect(after.is_late).toBe(true);
        expect(before.is_late).toBe(false);
    });

    test("AC33: a card dated 2026-12-24 in the done column shows no mark", async () => {
        const ticket = await insertBoardTicket(world);
        const [, , done] = await insertBoard(ticket, world.budi);
        await insertCard(ticket, done!, world.budi, "Selesai tapi lewat tanggal", 0, { target_date: "2026-12-24" });

        const card = (await getBoard(world.budi.sub, ticket.number, world.sessions.budi, TODAY)).board!.columns[2]!.cards[0]!;

        expect(card.is_late).toBe(false);
    });

    test("AC34: 5 cards with 2 in the done column read 2 of 5; a board without cards reads 0 of 0", async () => {
        const ticket = await insertBoardTicket(world);
        const [todo, doing, done] = await insertBoard(ticket, world.budi);
        const empty = await insertBoardTicket(world);
        await insertBoard(empty, world.budi);
        await insertCard(ticket, todo!, world.budi, "1", 0);
        await insertCard(ticket, doing!, world.budi, "2", 0);
        await insertCard(ticket, doing!, world.budi, "3", 1);
        await insertCard(ticket, done!, world.budi, "4", 0);
        await insertCard(ticket, done!, world.budi, "5", 1);

        const withCards = await getBoard(world.budi.sub, ticket.number, world.sessions.budi, TODAY);
        const withoutCards = await getBoard(world.budi.sub, empty.number, world.sessions.budi, TODAY);

        expect(withCards.board!.progress).toEqual({ done: 2, total: 5 });
        expect(withoutCards.board!.progress).toEqual({ done: 0, total: 0 });
    });

    test("AC31 read part: a card assignee who left the ticket stays on the card with is_member false; the PIC and a helper are members", async () => {
        const ticket = await insertBoardTicket(world);
        const [todo] = await insertBoard(ticket, world.budi);
        await insertCard(ticket, todo!, world.budi, "Pelaksana helper", 0, { assignee: world.sari });
        await insertCard(ticket, todo!, world.budi, "Pelaksana PIC", 1, { assignee: world.budi });
        await prisma.ticketHelper.deleteMany({ where: { ticket_number: ticket.number, person_id: world.sari.person.id } });

        const cards = (await getBoard(world.andi.sub, ticket.number, world.sessions.andi, TODAY)).board!.columns[0]!.cards;

        expect(cards.map((card) => [card.assignee?.name, card.assignee?.is_member])).toEqual([["Sari", false], ["Budi", true]]);
    });
});

describe("getBoard: order and load (BR14, BR26, AC43)", () => {
    test("AC43: a board with 10 columns and 200 cards loads whole in one answer, columns and cards in order", async () => {
        const ticket = await insertBoardTicket(world);
        const columns = await insertBoard(ticket, world.budi, Array.from({ length: 10 }, (_, index) => ({ name: `Kolom ${index}`, is_done: index === 9 })));
        for (const [index, column] of columns.entries()) await insertCards(ticket, column, world.budi, 20, 0, `K${index}-`);

        const answer = await getBoard(world.andi.sub, ticket.number, world.sessions.andi, TODAY);

        expect(answer.board!.columns.map((column) => column.name)).toEqual(Array.from({ length: 10 }, (_, index) => `Kolom ${index}`));
        expect(answer.board!.columns.every((column) => column.cards.length === 20)).toBe(true);
        expect(answer.board!.columns[3]!.cards.map((card) => card.position)).toEqual(Array.from({ length: 20 }, (_, index) => index));
        expect(answer.board!.columns[3]!.cards[0]!.title).toBe("K3- 0");
        expect(answer.board!.progress).toEqual({ done: 20, total: 200 });
    });

    test("columns and cards read by position, then creation time, then id, so a stale gap never breaks the order", async () => {
        const ticket = await insertBoardTicket(world);
        const [todo, doing] = await insertBoard(ticket, world.budi);
        await prisma.ticketBoardColumn.update({ where: { id: doing!.id }, data: { position: 7 } });
        await insertCard(ticket, todo!, world.budi, "Akhir", 5);
        await insertCard(ticket, todo!, world.budi, "Awal", 2);

        const answer = await getBoard(world.budi.sub, ticket.number, world.sessions.budi, TODAY);

        expect(answer.board!.columns.map((column) => column.name)).toEqual(["Belum mulai", "Selesai", "Dikerjakan"]);
        expect(answer.board!.columns[0]!.cards.map((card) => card.title)).toEqual(["Awal", "Akhir"]);
    });

    test("CODE r1 C1 F4: equal positions are broken by creation time, then by id", async () => {
        const ticket = await insertBoardTicket(world);
        await prisma.ticketBoard.create({ data: { ticket_number: ticket.number, created_by_id: world.budi.person.id } });
        const at = (offsetSeconds: number) => new Date(Date.UTC(2026, 11, 20, 8, 0, offsetSeconds));
        const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
        const column = (name: string, createdAt: Date, columnId: string) =>
            prisma.ticketBoardColumn.create({ data: { id: columnId, ticket_number: ticket.number, name, position: 0, created_at: createdAt } });
        // The later column is inserted first, and the pair with the same time is inserted with the larger id first.
        await column("Terlambat", at(30), id(1));
        await column("Kembar B", at(10), id(3));
        await column("Kembar A", at(10), id(2));
        await column("Awal", at(5), id(4));
        const [first] = await prisma.ticketBoardColumn.findMany({ where: { ticket_number: ticket.number }, orderBy: { name: "asc" } });
        const card = (title: string, createdAt: Date, cardId: string) =>
            prisma.ticketBoardCard.create({
                data: { id: cardId, ticket_number: ticket.number, column_id: first!.id, title, position: 0, created_at: createdAt, created_by_id: world.budi.person.id, updated_by_id: world.budi.person.id },
            });
        await card("Terlambat", at(30), id(1));
        await card("Kembar B", at(10), id(3));
        await card("Kembar A", at(10), id(2));
        await card("Awal", at(5), id(4));

        const answer = await getBoard(world.budi.sub, ticket.number, world.sessions.budi, TODAY);

        const expected = ["Awal", "Kembar A", "Kembar B", "Terlambat"];
        expect(answer.board!.columns.map((item) => item.name)).toEqual(expected);
        expect(answer.board!.columns.find((item) => item.id === first!.id)!.cards.map((item) => item.title)).toEqual(expected);
    });

    test("the answer never carries a ticket id, a person email, or the board key of a server field", async () => {
        const ticket = await insertBoardTicket(world);
        const [todo] = await insertBoard(ticket, world.budi);
        await insertCard(ticket, todo!, world.budi, "Kartu", 0, { assignee: world.sari });

        const text = JSON.stringify(await getBoard(world.budi.sub, ticket.number, world.sessions.budi, TODAY));

        expect(text).not.toContain("@test.local");
        expect(text).not.toContain("ticket_number");
        expect(text).not.toContain(PREFIX);
    });
});
