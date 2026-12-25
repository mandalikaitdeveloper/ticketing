import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { addCalendarDays } from "../../../lib/calendar-date.js";
import { businessNow } from "../../../lib/clock.js";
import { jakartaToday } from "../../../lib/working-time.js";
import { getBoard } from "../../../modules/application/ticket/board/board.service.js";
import { cleanupBoards, createBoardWorld, insertBoard, insertBoardTicket, insertCard, type BoardWorld } from "./board.fixture.js";

// CODE r1 C1 F3 (flow.md → Read sequence): `getBoard` without a `now` argument reads the business clock (`businessNow()`).
// This file runs only inside the child process of `board-clock.test.ts`, which sets `TEST_CLOCK_AT` to Jakarta noon on 2031-03-10.
// Its name has no `.test.` part, so a plain `bun test` never collects it. A direct run without `TEST_CLOCK_AT` fails at once.
if ((process.env["TEST_CLOCK_AT"] ?? "") === "") throw new Error("board-clock.offset.suite.ts needs TEST_CLOCK_AT; run it through board-clock.test.ts");
const PREFIX = "tbk-";

let world: BoardWorld;

beforeEach(async () => {
    world = await createBoardWorld(PREFIX);
});
afterEach(async () => {
    await cleanupBoards(PREFIX);
});

describe("getBoard with no `now` argument", () => {
    test("marks a card late by the Jakarta date of the business clock, at a fixed date far from the system date", async () => {
        const businessToday = jakartaToday(businessNow());
        expect(businessToday).toBe("2031-03-10");
        const systemToday = jakartaToday(new Date());
        expect(businessToday).not.toBe(systemToday);
        const ticket = await insertBoardTicket(world);
        const [, doing] = await insertBoard(ticket, world.budi);
        // Yesterday of the business clock is still in the future of the system clock: only the business clock makes it late.
        await insertCard(ticket, doing!, world.budi, "Kemarin", 0, { target_date: addCalendarDays(businessToday, -1) });
        await insertCard(ticket, doing!, world.budi, "Hari ini", 1, { target_date: businessToday });

        const cards = (await getBoard(world.budi.sub, ticket.number, world.sessions.budi)).board!.columns[1]!.cards;

        expect(cards.map((card) => [card.title, card.is_late])).toEqual([["Kemarin", true], ["Hari ini", false]]);
    });
});
