/** @vitest-environment jsdom */
/**
 * A mouse drag over a stubbed layout: jsdom has no layout, so every rect comes from here.
 * Columns are 288 px wide with a gap of 12 px; cards are 40 px high with a gap of 8 px from y 50.
 */
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { boardQueries } from "@/features/ticket/board/board.queries";
import * as boards from "@/features/ticket/board/board.service";
import { ids, makeBoard, makeCard } from "./board.fixture";
import { column, dragStatus, open, pause, prepareTicket } from "./board.harness";

vi.mock("@tanstack/react-router", async (importOriginal) => ({
    ...await importOriginal<typeof import("@tanstack/react-router")>(),
    Link: ({ children }: { children: React.ReactNode }) => <a href="/">{children}</a>,
}));
vi.mock("@/features/ticket/ticket.service", () => ({ detail: vi.fn(), changes: vi.fn() }));
vi.mock("@/features/ticket/reply/reply.service", () => ({ list: vi.fn() }));
vi.mock("@/features/ticket/board/board.service", () => ({ get: vi.fn(), moveCard: vi.fn(), moveColumn: vi.fn() }));

const rect = (left: number, top: number, width: number, height: number) => DOMRect.fromRect({ x: left, y: top, width, height });
const columnSections = () => [...document.querySelectorAll('section[aria-labelledby^="board-column-name-"]')];

function layoutRect(this: Element): DOMRect {
    if (this.classList.contains("overflow-x-auto")) return rect(0, 0, 900, 312);
    const columns = columnSections();
    if (columns.includes(this)) return rect(columns.indexOf(this) * 300, 0, 288, 300);
    const section = this.closest("section");
    if (this.tagName === "LI" && section) {
        const cards = [...section.querySelectorAll("li:not([aria-hidden])")];
        return rect(columns.indexOf(section) * 300 + 8, 50 + cards.indexOf(this) * 48, 272, 40);
    }
    return rect(0, 0, 0, 0);
}

/** The height of a sticky page header over the board; 0 means none. */
let headerBottom = 0;
let pointer = { x: 0, y: 0 };

/** What the browser finds at a point: the drag overlay first, then the header, the board, or the page. */
function elementsFromPoint(x: number, y: number): Element[] {
    const overlay = document.querySelector(".board-drag-overlay");
    const board = document.querySelector(".overflow-x-auto")!;
    const inBoard = x >= 0 && x <= 900 && y >= 0 && y <= 312;
    const below = y < headerBottom ? document.querySelector("header")! : inBoard ? board : document.body;
    return overlay ? [overlay, below] : [below];
}

beforeEach(() => {
    headerBottom = 0;
    document.elementsFromPoint = elementsFromPoint;
    prepareTicket();
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(layoutRect);
    vi.mocked(boards.moveCard).mockReturnValue(new Promise(() => undefined));
    vi.mocked(boards.moveColumn).mockReturnValue(new Promise(() => undefined));
});
afterEach(() => { vi.resetAllMocks(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

/** "Belum mulai" = [Siapkan server, Uji ekspor, Ketiga], "Dikerjakan" = [], "Selesai" = [Reproduksi galat]. */
const threeCards = () => {
    const answer = makeBoard();
    answer.board!.columns[0]!.cards.push(makeCard({ id: "d", title: "Ketiga", position: 2 }));
    return answer;
};

async function lift(element: Element, x: number, y: number) {
    fireEvent.mouseDown(element, { button: 0, clientX: x, clientY: y });
    pointer = { x: x + 10, y };
    fireEvent.mouseMove(document, { clientX: x + 10, clientY: y });
    await pause();
    // The release check looks below the overlay, so the overlay must carry its class.
    expect(document.querySelector(".board-drag-overlay")).not.toBeNull();
}
async function moveTo(x: number, y: number) {
    pointer = { x, y };
    fireEvent.mouseMove(document, { clientX: x, clientY: y });
    await pause();
}
/** A real mouseup carries its own position, which can be newer than the last move that the screen has drawn. */
async function release(x = pointer.x, y = pointer.y) {
    fireEvent.mouseUp(document, { clientX: x, clientY: y });
    await pause(10);
}
const card = (name: string) => screen.getByRole("button", { name });
const handle = (name: string) => screen.getByRole("button", { name: `Geser kolom ${name}` });

describe("pointer drag of a card", () => {
    it("moves the line, the announcement, and the write together across the middle of one card (B-F1)", async () => {
        await open(threeCards());
        await lift(card("Siapkan server"), 100, 60);
        await moveTo(700, 62);
        await waitFor(() => expect(dragStatus()).toBe("Kartu Siapkan server berada di Selesai, posisi 1 dari 2."));
        const line = () => screen.getByTestId("drop-line");
        const before = () => line().nextElementSibling?.textContent ?? "";
        expect(before()).toContain("Reproduksi galat");
        await moveTo(700, 78);
        await waitFor(() => expect(dragStatus()).toBe("Kartu Siapkan server berada di Selesai, posisi 2 dari 2."));
        expect(line().nextElementSibling).toBeNull();
        await release();
        expect(boards.moveCard).toHaveBeenCalledExactlyOnceWith(1087, ids.a, { column_id: ids.done, position: 1 });
    });

    it("drops into the slot of a gap between two cards (B-F3)", async () => {
        await open(threeCards());
        await lift(card("Reproduksi galat"), 700, 60);
        await moveTo(100, 94);
        await release();
        expect(boards.moveCard).toHaveBeenCalledExactlyOnceWith(1087, ids.c, { column_id: ids.todo, position: 1 });
    });

    it("sends nothing for a release outside the board (B-F2)", async () => {
        await open(threeCards());
        await lift(card("Siapkan server"), 100, 60);
        await moveTo(700, 60);
        await moveTo(400, -40);
        await waitFor(() => expect(dragStatus()).toBe("Kartu Siapkan server di luar papan."));
        expect(screen.queryByTestId("drop-line")).toBeNull();
        await release();
        expect(dragStatus()).toBe("Pemindahan kartu Siapkan server dibatalkan.");
        expect(boards.moveCard).not.toHaveBeenCalled();
        expect(column("Belum mulai").getByRole("button", { name: "Siapkan server" })).toBeTruthy();
    });
});

describe("pointer drag of a column", () => {
    it("moves to the column under the pointer", async () => {
        await open(threeCards());
        await lift(handle("Belum mulai"), 20, 20);
        await moveTo(700, 20);
        await release();
        expect(boards.moveColumn).toHaveBeenCalledExactlyOnceWith(1087, ids.todo, { position: 2 });
    });

    it("sends nothing for a release outside the board (B-F2)", async () => {
        await open(threeCards());
        await lift(handle("Belum mulai"), 20, 20);
        await moveTo(700, 20);
        await moveTo(700, 500);
        await release();
        expect(boards.moveColumn).not.toHaveBeenCalled();
    });
});

describe("the destination at release (R2-S-F4, R2-T-F2)", () => {
    it.each([
        ["card", () => card("Siapkan server"), 100, 60, "moveCard"],
        ["column", () => handle("Belum mulai"), 20, 20, "moveColumn"],
    ] as const)("sends no %s move for a release under the sticky header", async (_kind, element, x, y, write) => {
        headerBottom = 30;
        await open(threeCards());
        await lift(element(), x, y);
        await moveTo(700, 10);
        await release();
        expect(boards[write]).not.toHaveBeenCalled();
        expect(dragStatus()).toContain("dibatalkan");
    });

    it.each([
        ["card", () => card("Siapkan server"), 100, 60, "moveCard"],
        ["column", () => handle("Belum mulai"), 20, 20, "moveColumn"],
    ] as const)("sends no %s move for a release outside, right after a preview inside", async (_kind, element, x, y, write) => {
        await open(threeCards());
        await lift(element(), x, y);
        await moveTo(700, 60);
        await release(700, -40);
        expect(boards[write]).not.toHaveBeenCalled();
        expect(dragStatus()).toContain("dibatalkan");
    });

    it("moves to the release point when the last preview was outside", async () => {
        await open(threeCards());
        await lift(card("Siapkan server"), 100, 60);
        await moveTo(400, -40);
        await release(700, 78);
        expect(boards.moveCard).toHaveBeenCalledExactlyOnceWith(1087, ids.a, { column_id: ids.done, position: 1 });
    });

    it.each([
        ["inside", 62, 1],
        ["outside", -40, 0],
    ])("takes the point of the lifted finger, %s the board", async (_name, y, writes) => {
        await open(threeCards());
        const point = (clientX: number, clientY: number) => [{ clientX, clientY, identifier: 0 }];
        const source = card("Siapkan server");
        fireEvent.touchStart(source, { touches: point(100, 60), changedTouches: point(100, 60) });
        await pause(300);
        fireEvent.touchMove(source, { touches: point(700, 62) });
        await pause();
        fireEvent.touchEnd(source, { touches: [], changedTouches: point(700, y) });
        await pause(10);
        expect(boards.moveCard).toHaveBeenCalledTimes(writes);
    });
});

describe("auto-scroll during a drag (R2-V4)", () => {
    // Scroll snap turns each small auto-scroll step into a jump to the next column, so it is off while a drag runs.
    it("has no scroll snap while a card is in the air", async () => {
        await open(threeCards());
        const board = () => document.querySelector(".overflow-x-auto")!.classList;
        expect(board().contains("snap-x")).toBe(true);
        await lift(card("Siapkan server"), 100, 60);
        expect(board().contains("snap-x")).toBe(false);
        await release();
        expect(board().contains("snap-x")).toBe(true);
    });
});

const finger = (identifier: number, clientX: number, clientY: number) => ({ identifier, clientX, clientY });
/** A long press of finger 0 on an element, then a move to the done column. */
async function touchLift(source: Element) {
    const start = [finger(0, 100, 60)];
    fireEvent.touchStart(source, { touches: start, changedTouches: start });
    await pause(300);
    fireEvent.touchMove(source, { touches: [finger(0, 700, 62)] });
    await pause();
}
async function touchDrop(source: Element) {
    fireEvent.touchEnd(source, { touches: [], changedTouches: [finger(0, 700, 62)] });
    await pause(10);
}

describe("the release of a touch drag (R3-F1, R3-F2)", () => {
    it("ignores a second finger on the same card that moves away and lifts first", async () => {
        await open(threeCards());
        const source = card("Siapkan server");
        const first = finger(0, 100, 60);
        fireEvent.touchStart(source, { touches: [first], changedTouches: [first] });
        await pause(300);
        const second = finger(1, 120, 70);
        fireEvent.touchStart(source, { touches: [first, second], changedTouches: [second] });
        const away = finger(1, 700, 62);
        fireEvent.touchMove(source, { touches: [first, away], changedTouches: [away] });
        await pause();
        fireEvent.touchEnd(source, { touches: [first], changedTouches: [away] });
        await pause(10);
        expect(boards.moveCard).not.toHaveBeenCalled();
        expect(dragStatus()).toBe("Pemindahan kartu Siapkan server dibatalkan.");
    });

    it("never takes the point of an earlier drag, also when the lift does not reach the window", async () => {
        // The first move must answer: a second one would only wait behind a pending first one.
        vi.mocked(boards.moveCard).mockResolvedValue(threeCards());
        await open(threeCards());
        const moved = card("Siapkan server");
        await touchLift(moved);
        await touchDrop(moved);
        expect(boards.moveCard).toHaveBeenCalledOnce();

        const source = card("Uji ekspor");
        await touchLift(source);
        // As when a reload removes the handle: the sensor still hears its target, the window does not.
        source.remove();
        await touchDrop(source);
        expect(boards.moveCard).toHaveBeenCalledOnce();
    });
});

describe("a board that turns read only during a drag (R3-F2)", () => {
    const keys = async (element: Element, code: string) => {
        fireEvent.keyDown(element, { code });
        await pause(10);
    };

    it.each([
        ["a card, mouse", "moveCard", "Pemindahan kartu Siapkan server dibatalkan.",
            async () => { await lift(card("Siapkan server"), 100, 60); await moveTo(700, 62); }, () => release()],
        ["a column, mouse", "moveColumn", "Pemindahan kolom Belum mulai dibatalkan.",
            async () => { await lift(handle("Belum mulai"), 20, 20); await moveTo(700, 20); }, () => release()],
        ["a card, keyboard", "moveCard", "Pemindahan kartu Siapkan server dibatalkan.",
            async () => { await keys(card("Siapkan server"), "Space"); await keys(document.body, "ArrowRight"); }, () => keys(document.body, "Space")],
        ["a column, keyboard", "moveColumn", "Pemindahan kolom Belum mulai dibatalkan.",
            async () => { await keys(handle("Belum mulai"), "Space"); await keys(document.body, "ArrowRight"); }, () => keys(document.body, "Space")],
    ] as const)("sends nothing when %s is dropped", async (_name, write, announcement, start, drop) => {
        const { client } = await open(threeCards());
        await start();
        vi.mocked(boards.get).mockResolvedValue({ ...threeCards(), can_edit: false });
        await act(() => client.refetchQueries({ queryKey: boardQueries.detail(1087).queryKey }));
        await pause(10);
        await drop();
        expect(boards[write]).not.toHaveBeenCalled();
        expect(dragStatus()).toBe(announcement);
    });
});

describe("the edge of the auto-scroll (R3-F3)", () => {
    // The board is 900 px wide with 1200 px of columns; the strip that scrolls is 45 px wide.
    it("does not scroll 60 px from the edge and scrolls slowly at the edge", async () => {
        await open(threeCards());
        const area = document.querySelector<HTMLElement>(".overflow-x-auto")!;
        const scrollBy = vi.fn();
        area.style.overflowX = "auto";
        Object.defineProperties(area, { scrollWidth: { value: 1200 }, clientWidth: { value: 900 }, scrollBy: { value: scrollBy } });
        await lift(card("Siapkan server"), 100, 150);
        await moveTo(840, 150);
        await pause(50);
        expect(scrollBy).not.toHaveBeenCalled();
        await moveTo(895, 150);
        await pause(50);
        expect(scrollBy).toHaveBeenCalled();
        // At most `acceleration` px for each step at the edge.
        expect(Math.max(...scrollBy.mock.calls.map(([x]) => x as number))).toBeLessThanOrEqual(2);
        await release();
    });
});
