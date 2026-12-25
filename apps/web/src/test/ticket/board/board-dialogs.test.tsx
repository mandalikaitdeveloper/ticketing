/** @vitest-environment jsdom */
import type { QueryClient } from "@tanstack/react-query";
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ResponseTicketBoardDTO } from "@ticketing/shared/ticket/board/board.schema";
import { boardQueries } from "@/features/ticket/board/board.queries";
import * as boards from "@/features/ticket/board/board.service";
import * as tickets from "@/features/ticket/ticket.service";
import { makeBoard } from "./board.fixture";
import { activeTicket, choose, column, dialog, open, pause, prepareTicket, type } from "./board.harness";

vi.mock("@tanstack/react-router", async (importOriginal) => ({
    ...await importOriginal<typeof import("@tanstack/react-router")>(),
    Link: ({ children }: { children: React.ReactNode }) => <a href="/">{children}</a>,
}));
vi.mock("@/features/ticket/ticket.service", () => ({ detail: vi.fn(), changes: vi.fn() }));
vi.mock("@/features/ticket/reply/reply.service", () => ({ list: vi.fn() }));
vi.mock("@/features/ticket/board/board.service", () => ({
    get: vi.fn(), addColumn: vi.fn(), renameColumn: vi.fn(), addCard: vi.fn(), updateCard: vi.fn(), moveCard: vi.fn(),
    deleteCard: vi.fn(), deleteColumn: vi.fn(),
}));

beforeEach(() => prepareTicket());
afterEach(() => { vi.resetAllMocks(); vi.unstubAllGlobals(); });

const READ_ONLY = "Tiket tidak aktif lagi. Papan sekarang hanya bisa dibaca.";
const pending = () => new Promise<ResponseTicketBoardDTO>(() => undefined);

/** The next GET brings `answer`, as after a change in another session. */
async function reload(client: QueryClient, answer: ResponseTicketBoardDTO) {
    vi.mocked(boards.get).mockResolvedValue(answer);
    await act(() => client.refetchQueries({ queryKey: boardQueries.detail(1087).queryKey }));
    await pause(5);
}

const writes = () => [boards.addColumn, boards.renameColumn, boards.updateCard, boards.moveCard, boards.deleteCard, boards.deleteColumn]
    .flatMap((write): unknown[][] => vi.mocked(write).mock.calls);

describe("a dialog that is open when the board turns read only (B-F6, C-F3)", () => {
    const openers = {
        "Ubah kartu": async () => {
            fireEvent.click(screen.getByRole("button", { name: "Siapkan server" }));
            type(await dialog("Ubah kartu"), /Judul/, "Draf");
        },
        "Tambah kolom": async () => {
            fireEvent.click(screen.getByRole("button", { name: "Kolom" }));
            type(await dialog("Tambah kolom"), /Nama kolom/, "Draf");
        },
        "Pindahkan kartu": () => choose("Menu kartu Siapkan server", "Pindahkan ke…"),
        "Hapus kartu Siapkan server?": () => choose("Menu kartu Siapkan server", "Hapus"),
        "Hapus kolom Dikerjakan?": () => choose("Menu kolom Dikerjakan", "Hapus kolom"),
    };

    it.each([
        ["Ubah kartu", "Simpan"], ["Tambah kolom", "Tambah"], ["Pindahkan kartu", "Pindahkan"],
    ] as const)("keeps %s with the reason and sends nothing", async (name, submit) => {
        const { client } = await open();
        await openers[name]();
        await dialog(name);
        await reload(client, makeBoard(false));
        const shown = await dialog(name);
        expect(shown.getByText(READ_ONLY)).toBeTruthy();
        fireEvent.click(shown.getByRole("button", { name: submit }));
        await pause(10);
        expect(writes()).toEqual([]);
        expect(screen.getByRole("dialog", { name })).toBeTruthy();
        if (name === "Ubah kartu") expect(shown.getByRole("textbox", { name: /Judul/ })).toHaveProperty("value", "Draf");
        if (name === "Tambah kolom") expect(shown.getByRole("textbox", { name: /Nama kolom/ })).toHaveProperty("value", "Draf");
    });

    // A delete confirmation has no draft to keep, so no destructive button stays on a read-only board (DS-O03).
    it.each(["Hapus kartu Siapkan server?", "Hapus kolom Dikerjakan?"] as const)("closes %s and keeps it closed", async (name) => {
        const { client } = await open();
        await openers[name]();
        await dialog(name);
        await reload(client, makeBoard(false));
        await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
        expect(screen.queryByRole("button", { name: "Hapus" })).toBeNull();
        expect(document.activeElement).toBe(screen.getByTestId("board"));
        // The dialog does not come back when the board is editable again.
        await reload(client, makeBoard());
        await pause(10);
        expect(screen.queryByRole("dialog")).toBeNull();
        expect(writes()).toEqual([]);
    });
});

describe("move dialog", () => {
    it("sends one move for two quick submits (B-F7)", async () => {
        // The answer must arrive: a second move would only wait behind a pending first one.
        vi.mocked(boards.moveCard).mockResolvedValue(makeBoard());
        await open();
        await choose("Menu kartu Siapkan server", "Pindahkan ke…");
        const form = (await dialog("Pindahkan kartu")).getByRole("button", { name: "Pindahkan" }).closest("form")!;
        await act(async () => { fireEvent.submit(form); fireEvent.submit(form); });
        await pause(20);
        expect(boards.moveCard).toHaveBeenCalledOnce();
    });

    it("stays open with a field error when the chosen column is gone (B-F8)", async () => {
        const { client } = await open();
        await choose("Menu kartu Siapkan server", "Pindahkan ke…");
        const move = await dialog("Pindahkan kartu");
        fireEvent.click(move.getByRole("combobox", { name: /Kolom/ }));
        fireEvent.click(await screen.findByRole("option", { name: "Dikerjakan" }));
        const without = makeBoard();
        without.board!.columns.splice(1, 1);
        await reload(client, without);
        fireEvent.click(move.getByRole("button", { name: "Pindahkan" }));
        expect(await move.findByText("Kolom ini sudah tidak ada. Pilih kolom lain.")).toBeTruthy();
        expect(boards.moveCard).not.toHaveBeenCalled();
    });
});

describe("focus after the card dialog (B-F9, C-F10)", () => {
    it.each([
        ["the menu", () => choose("Menu kartu Siapkan server", "Ubah"), "Menu kartu Siapkan server"],
        ["the title", async () => { fireEvent.click(screen.getByRole("button", { name: "Siapkan server" })); }, "Siapkan server"],
    ])("returns to %s that opened it", async (_name, openIt, opener) => {
        await open();
        await openIt();
        fireEvent.click((await dialog("Ubah kartu")).getByRole("button", { name: "Batal" }));
        await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: opener })));
    });
});

describe("quick add", () => {
    const openQuickAdd = (name = "Dikerjakan") => {
        fireEvent.click(column(name).getByRole("button", { name: "Kartu" }));
        return column(name).getByRole("textbox", { name: "Judul kartu" });
    };

    it("cannot close or open twice while its card is being added (C-F4)", async () => {
        vi.mocked(boards.addCard).mockReturnValue(pending());
        await open();
        const input = openQuickAdd();
        fireEvent.change(input, { target: { value: "Uji" } });
        await act(async () => { fireEvent.submit(input.closest("form")!); });
        await pause(5);
        fireEvent.keyDown(input, { key: "Escape" });
        fireEvent.click(column("Dikerjakan").getByRole("button", { name: "Batal" }));
        expect(column("Dikerjakan").getByRole("textbox", { name: "Judul kartu" })).toBeTruthy();
        expect(column("Belum mulai").getByRole("button", { name: "Kartu" })).toHaveProperty("disabled", true);
        // Also a new mount of the tab cannot start a second add.
        fireEvent.mouseDown(screen.getByRole("tab", { name: "Deskripsi" }), { button: 0 });
        fireEvent.mouseDown(screen.getByRole("tab", { name: "Papan" }), { button: 0 });
        await pause(5);
        expect(column("Dikerjakan").getByRole("button", { name: "Kartu" })).toHaveProperty("disabled", true);
        expect(boards.addCard).toHaveBeenCalledOnce();
    });

    it("returns the focus to the cleared input after Tambah (C-F6)", async () => {
        vi.mocked(boards.addCard).mockResolvedValue(makeBoard());
        await open();
        const input = openQuickAdd();
        fireEvent.change(input, { target: { value: "Uji" } });
        const add = column("Dikerjakan").getByRole("button", { name: "Tambah" });
        add.focus();
        fireEvent.click(add);
        await waitFor(() => expect(input).toHaveProperty("value", ""));
        await waitFor(() => expect(document.activeElement).toBe(input));
    });

    it.each(["Escape", "Batal"])("closes with %s from a form button and returns the focus to Kartu (C-F6)", async (way) => {
        await open();
        openQuickAdd();
        const cancel = column("Dikerjakan").getByRole("button", { name: "Batal" });
        cancel.focus();
        if (way === "Escape") fireEvent.keyDown(cancel, { key: "Escape" });
        else fireEvent.click(cancel);
        await pause(5);
        expect(screen.queryByRole("textbox", { name: "Judul kartu" })).toBeNull();
        expect(document.activeElement).toBe(column("Dikerjakan").getByRole("button", { name: "Kartu" }));
    });
});

describe("delete dialog", () => {
    it("cannot be dismissed while the delete is pending (C-F5)", async () => {
        vi.mocked(boards.deleteCard).mockReturnValue(pending());
        await open();
        await choose("Menu kartu Siapkan server", "Hapus");
        const confirm = await dialog("Hapus kartu Siapkan server?");
        fireEvent.click(confirm.getByRole("button", { name: "Hapus" }));
        await pause(5);
        fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
        fireEvent.click(confirm.getByRole("button", { name: /close|tutup/i }));
        await pause(5);
        expect(screen.getByRole("dialog", { name: "Hapus kartu Siapkan server?" })).toBeTruthy();
    });
});

describe("card dialog layout", () => {
    const openCard = async () => {
        fireEvent.click(screen.getByRole("button", { name: "Siapkan server" }));
        return dialog("Ubah kartu");
    };
    const helpers = (count: number) => Array.from({ length: count }, (_, index) => ({
        id: `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`, name: `Staf ${index}`,
    }));

    it.each([[10, false], [11, true]])("with %i helpers shows the search box of the picker: %s (C-F9)", async (count, searchable) => {
        vi.mocked(tickets.detail).mockResolvedValue(activeTicket({ helpers: helpers(count) }));
        await open();
        fireEvent.click((await openCard()).getByRole("combobox", { name: /Pelaksana/ }));
        await screen.findAllByRole("option");
        expect(screen.queryByPlaceholderText("Cari...") !== null).toBe(searchable);
    });

    it("puts its fields in one column (C-F11, DS-O01)", async () => {
        await open();
        await openCard();
        expect(screen.getByRole("dialog").querySelector('[class*="grid-cols-2"]')).toBeNull();
    });
});

describe("tooltips of the icon buttons (B-F10, DS-B05)", () => {
    it.each(["Geser kolom Dikerjakan", "Menu kolom Dikerjakan", "Menu kartu Siapkan server"])("shows the name of %s", async (name) => {
        await open();
        act(() => { screen.getByRole("button", { name }).focus(); });
        expect((await screen.findByRole("tooltip")).textContent).toBe(name);
    });
});

