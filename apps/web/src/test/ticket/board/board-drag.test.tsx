/** @vitest-environment jsdom */
/**
 * A mouse drag over a stubbed layout: jsdom has no layout, so every rect comes from here.
 * Columns are 288 px wide with a gap of 12 px; cards are 40 px high with a gap of 8 px from y 50.
 */
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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

beforeEach(() => {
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
    fireEvent.mouseMove(document, { clientX: x + 10, clientY: y });
    await pause();
}
async function moveTo(x: number, y: number) {
    fireEvent.mouseMove(document, { clientX: x, clientY: y });
    await pause();
}
async function release() {
    fireEvent.mouseUp(document);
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
