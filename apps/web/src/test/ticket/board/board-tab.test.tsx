/** @vitest-environment jsdom */
import { QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Provider } from "jotai";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ResponseTicketBoardDTO } from "@ticketing/shared/ticket/board/board.schema";
import { Route } from "@/app/(application)/ticket/$number";
import { boardQueries } from "@/features/ticket/board/board.queries";
import * as boards from "@/features/ticket/board/board.service";
import * as tickets from "@/features/ticket/ticket.service";
import { ApiClientError } from "@/lib/api";
import { errorAtom } from "@/shared/store";
import { assignmentStore } from "@/test/ticket/ticket.fixture";
import { cached, ids, makeBoard, makeCard, makeColumn } from "./board.fixture";
import {
    activeTicket, boardTab, choose, column, dialog, dragStatus, K, newClient, open, openMenu, prepareTicket, sari, setup, STAFF, type,
} from "./board.harness";

const location = vi.hoisted(() => ({ hash: "" }));
vi.mock("@tanstack/react-router", async (importOriginal) => ({
    ...await importOriginal<typeof import("@tanstack/react-router")>(),
    Link: ({ children }: { children: React.ReactNode }) => <a href="/">{children}</a>,
    useLocation: ({ select }: { select: (value: { hash: string }) => unknown }) => select(location),
}));
vi.mock("@/features/ticket/ticket.service", () => ({ detail: vi.fn(), changes: vi.fn() }));
vi.mock("@/features/ticket/reply/reply.service", () => ({ list: vi.fn() }));
vi.mock("@/features/ticket/board/board.service", () => ({
    get: vi.fn(), create: vi.fn(), addColumn: vi.fn(), renameColumn: vi.fn(), moveColumn: vi.fn(), markDone: vi.fn(),
    deleteColumn: vi.fn(), addCard: vi.fn(), updateCard: vi.fn(), moveCard: vi.fn(), deleteCard: vi.fn(),
}));

beforeEach(() => {
    location.hash = "";
    prepareTicket();
});
afterEach(() => { vi.resetAllMocks(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

const former = "99999999-9999-4999-8999-999999999999";

describe("Papan tab gate", () => {
    it("stays hidden without an IT read key and sends no board request", async () => {
        vi.mocked(boards.get).mockResolvedValue(makeBoard());
        setup({ permissions: [K.ticketReadOwn, K.ticketWork] });
        await screen.findByRole("tab", { name: "Deskripsi" });
        await act(async () => {});
        expect(boardTab()).toBeNull();
        expect(boards.get).not.toHaveBeenCalled();
        expect(screen.getByRole("tab", { selected: true }).textContent).toBe("Deskripsi");
    });

    it("waits for a 200 of this visit, never a cached answer", async () => {
        const client = newClient();
        client.setQueryData(boardQueries.detail(1087).queryKey, cached(), { updatedAt: Date.now() - 60_000 });
        let answer: (value: ResponseTicketBoardDTO) => void = () => undefined;
        vi.mocked(boards.get).mockReturnValue(new Promise((resolve) => { answer = resolve; }));
        setup({ client });
        await screen.findByRole("tab", { name: "Deskripsi" });
        await waitFor(() => expect(boards.get).toHaveBeenCalledWith(1087));
        expect(boardTab()).toBeNull();
        expect(screen.getByRole("tab", { selected: true }).textContent).toBe("Deskripsi");
        await act(async () => { answer(makeBoard()); });
        expect((await screen.findByRole("tab", { name: "Papan" })).getAttribute("aria-selected")).toBe("true");
    });

    it("stays hidden after a 404, also with a cached board", async () => {
        const client = newClient();
        client.setQueryData(boardQueries.detail(1087).queryKey, cached(), { updatedAt: Date.now() - 60_000 });
        vi.mocked(boards.get).mockRejectedValue(new ApiClientError(404, "Tiket tidak ditemukan"));
        setup({ client });
        await screen.findByRole("tab", { name: "Deskripsi" });
        await waitFor(() => expect(boards.get).toHaveBeenCalled());
        await act(async () => {});
        expect(boardTab()).toBeNull();
        expect(screen.queryByRole("region", { name: "Belum mulai" })).toBeNull();
    });

    it("keeps the board with a retry when a later reload fails", async () => {
        const { client } = await open();
        vi.mocked(boards.get).mockRejectedValueOnce(new ApiClientError(500, "Server rusak"));
        await act(() => client.refetchQueries({ queryKey: boardQueries.detail(1087).queryKey }));
        expect(await screen.findByText("Papan gagal dimuat.")).toBeTruthy();
        fireEvent.click(screen.getByRole("button", { name: "Coba lagi" }));
        await waitFor(() => expect(screen.queryByText("Papan gagal dimuat.")).toBeNull());
    });
});

describe("Papan tab gate of the two read keys and a refusal (D-F4)", () => {
    it("shows the tab to a reader with read-all alone", async () => {
        await open(makeBoard(false), { permissions: [K.ticketReadAll] });
        expect(column("Belum mulai").getByRole("button", { name: "Siapkan server" })).toBeTruthy();
    });

    it("never shows a cached board while the GET answers 403, and after it", async () => {
        const client = newClient();
        client.setQueryData(boardQueries.detail(1087).queryKey, cached(), { updatedAt: Date.now() - 60_000 });
        let refuse: (error: unknown) => void = () => undefined;
        vi.mocked(boards.get).mockReturnValue(new Promise((_resolve, reject) => { refuse = reject; }));
        setup({ client });
        await screen.findByRole("tab", { name: "Deskripsi" });
        await waitFor(() => expect(boards.get).toHaveBeenCalled());
        const hidden = () => {
            expect(boardTab()).toBeNull();
            expect(screen.queryByRole("button", { name: "Siapkan server" })).toBeNull();
        };
        hidden();
        await act(async () => { refuse(new ApiClientError(403, "Dilarang")); });
        hidden();
    });
});

describe("Papan route hash", () => {
    function renderRoute() {
        const navigate = vi.fn();
        vi.spyOn(Route, "useParams").mockReturnValue({ number: "1087" } as never);
        vi.spyOn(Route, "useSearch").mockReturnValue({ page: 2, reply_page: 3 } as never);
        vi.spyOn(Route, "useNavigate").mockReturnValue(navigate as never);
        const Component = Route.options.component!;
        render(<Provider store={assignmentStore(STAFF)}><QueryClientProvider client={newClient()}><Component /></QueryClientProvider></Provider>);
        return navigate;
    }

    it("opens a direct #papan link once the answer arrives", async () => {
        location.hash = "papan";
        vi.mocked(boards.get).mockResolvedValue(makeBoard());
        renderRoute();
        await waitFor(() => expect(screen.getByRole("tab", { selected: true }).textContent).toBe("Papan"));
    });

    it("keeps page and reply_page when the reader switches sections", async () => {
        vi.mocked(boards.get).mockResolvedValue(makeBoard());
        const navigate = renderRoute();
        await screen.findByRole("tab", { name: "Papan" });
        for (const [name, hash] of [["Papan", "papan"], [/^Balasan/, "balasan"], ["Riwayat", "riwayat"]] as const) {
            fireEvent.mouseDown(screen.getByRole("tab", { name }), { button: 0 });
            expect(navigate).toHaveBeenLastCalledWith({ search: true, hash, resetScroll: false });
        }
    });
});

describe("board states", () => {
    it("offers Buat papan to an editor", async () => {
        vi.mocked(boards.create).mockResolvedValue(makeBoard());
        await open({ can_edit: true, board: null });
        expect(screen.getByText("Belum ada papan untuk tiket ini.")).toBeTruthy();
        vi.mocked(boards.get).mockResolvedValue(makeBoard());
        fireEvent.click(screen.getByRole("button", { name: "Buat papan" }));
        expect(await screen.findByRole("region", { name: "Belum mulai" })).toBeTruthy();
        expect(boards.create).toHaveBeenCalledExactlyOnceWith(1087);
    });

    it("shows a reader only the empty text", async () => {
        await open({ can_edit: false, board: null });
        expect(screen.getByText("Belum ada papan untuk tiket ini.")).toBeTruthy();
        expect(screen.queryByRole("button", { name: "Buat papan" })).toBeNull();
    });

    it("shows the progress, the columns, and the card facts", async () => {
        const answer = makeBoard();
        answer.board!.columns[0]!.cards[0] = makeCard({ target_date: "2026-12-24", is_late: true, assignee: { id: former, name: "Bayu", is_member: false } });
        await open(answer);
        expect(screen.getByText("1 dari 3 kartu selesai")).toBeTruthy();
        expect(screen.getByRole("progressbar", { name: "Progres papan" })).toBeTruthy();
        const todo = column("Belum mulai");
        expect(todo.getByText("(2)")).toBeTruthy();
        expect(todo.getByText("24 Des 2026")).toBeTruthy();
        expect(todo.getByText("Lewat target")).toBeTruthy();
        expect(todo.getByText("Bayu")).toBeTruthy();
        expect(todo.getByText("Bukan anggota tiket lagi")).toBeTruthy();
        expect(column("Dikerjakan").getByText("Belum ada kartu.")).toBeTruthy();
        // The done column shows only the icon with its name, no text badge (user decision).
        expect(column("Selesai").getByRole("img", { name: "Kolom selesai" })).toBeTruthy();
        expect(column("Selesai").getAllByText("Selesai")).toHaveLength(1);
    });

    it("is read only with an Alert on an inactive ticket, without add, menu, or drag controls", async () => {
        vi.mocked(tickets.detail).mockResolvedValue(activeTicket({ status: "resolved" }));
        await open(makeBoard(false));
        expect(screen.getByText("Papan hanya bisa dibaca karena tiket tidak aktif.")).toBeTruthy();
        expect(screen.queryByRole("button", { name: /^(Menu|Geser) / })).toBeNull();
        expect(screen.queryByRole("button", { name: /^(Kolom|Kartu)$/ })).toBeNull();
    });

    it("shows no window Alert to a reader of an active ticket", async () => {
        await open(makeBoard(false));
        expect(screen.queryByText("Papan hanya bisa dibaca karena tiket tidak aktif.")).toBeNull();
        expect(screen.queryByRole("button", { name: /^Menu / })).toBeNull();
    });

    it("renders a column name and a card title with HTML as text (AB8)", async () => {
        const html = '<img src=x onerror="alert(1)">';
        const answer = makeBoard();
        answer.board!.columns = [makeColumn({ name: html, cards: [makeCard({ title: "<b>tebal</b>" })] })];
        await open(answer);
        expect(screen.getByRole("heading", { name: html })).toBeTruthy();
        expect(screen.getByRole("button", { name: "<b>tebal</b>" })).toBeTruthy();
        expect(document.querySelector("img[src='x'], b")).toBeNull();
    });
});

describe("cards", () => {
    it("adds cards one after another with Enter and closes with Escape", async () => {
        vi.mocked(boards.addCard).mockResolvedValue(makeBoard());
        await open();
        fireEvent.click(column("Dikerjakan").getByRole("button", { name: "Kartu" }));
        const input = column("Dikerjakan").getByRole("textbox", { name: "Judul kartu" });
        fireEvent.change(input, { target: { value: "  Siapkan server uji  " } });
        fireEvent.submit(input.closest("form")!);
        await waitFor(() => expect(boards.addCard).toHaveBeenCalledExactlyOnceWith(1087, { column_id: ids.doing, title: "Siapkan server uji" }));
        await waitFor(() => expect(input).toHaveProperty("value", ""));
        expect(document.activeElement).toBe(input);
        fireEvent.keyDown(input, { key: "Escape" });
        expect(screen.queryByRole("textbox", { name: "Judul kartu" })).toBeNull();
    });

    it("sends one create while it is pending, and the next one after it (D-F5)", async () => {
        let answer: (value: ResponseTicketBoardDTO) => void = () => undefined;
        vi.mocked(boards.addCard).mockImplementation(() => new Promise((resolve) => { answer = resolve; }));
        await open();
        fireEvent.click(column("Dikerjakan").getByRole("button", { name: "Kartu" }));
        const input = column("Dikerjakan").getByRole("textbox", { name: "Judul kartu" });
        const send = async (title: string) => {
            fireEvent.change(input, { target: { value: title } });
            await act(async () => { fireEvent.submit(input.closest("form")!); });
        };
        await send("Pertama");
        await send("Pertama");
        expect(boards.addCard).toHaveBeenCalledOnce();
        await act(async () => { answer(makeBoard()); });
        await waitFor(() => expect(input).toHaveProperty("value", ""));
        await send("Kedua");
        await waitFor(() => expect(boards.addCard).toHaveBeenLastCalledWith(1087, { column_id: ids.doing, title: "Kedua" }));
        expect(boards.addCard).toHaveBeenCalledTimes(2);
    });

    it("maps a 422 to the inline field and sends nothing for a blank title", async () => {
        vi.mocked(boards.addCard).mockRejectedValue(new ApiClientError(422, "x", { details: [{ path: "title", message: "Judul ditolak" }] }));
        await open();
        fireEvent.click(column("Dikerjakan").getByRole("button", { name: "Kartu" }));
        const scope = column("Dikerjakan");
        fireEvent.click(scope.getByRole("button", { name: "Tambah" }));
        expect(await scope.findByText("Judul kartu wajib diisi")).toBeTruthy();
        expect(boards.addCard).not.toHaveBeenCalled();
        type(scope, /Judul kartu/, "x");
        fireEvent.click(scope.getByRole("button", { name: "Tambah" }));
        expect(await scope.findByText("Judul ditolak")).toBeTruthy();
    });

    it("saves the changed fields and keeps a former member as an option", async () => {
        const answer = makeBoard();
        answer.board!.columns[0]!.cards[0] = makeCard({ notes: "Lama", assignee: { id: former, name: "Bayu", is_member: false } });
        vi.mocked(boards.updateCard).mockResolvedValue(answer);
        await open(answer);
        fireEvent.click(screen.getByRole("button", { name: "Siapkan server" }));
        const card = await dialog("Ubah kartu");
        expect(card.getByText(/Dibuat Dimas Staf IT/)).toBeTruthy();
        expect(card.getByText(/Diperbarui Dimas Staf IT/)).toBeTruthy();
        const assignee = card.getByRole("combobox", { name: /Pelaksana/ });
        expect(assignee.textContent).toContain("Bayu (bukan anggota tiket lagi)");
        fireEvent.click(assignee);
        expect((await screen.findAllByRole("option")).map((option) => option.textContent))
            .toEqual(["Tanpa pelaksana", "Dimas Staf IT (PIC)", "Sari Staf IT", "Bayu (bukan anggota tiket lagi)"]);
        fireEvent.click(screen.getByRole("option", { name: "Sari Staf IT" }));
        type(card, /Catatan/, "Baru");
        fireEvent.click(card.getByRole("button", { name: "Simpan" }));
        await waitFor(() => expect(boards.updateCard).toHaveBeenCalledExactlyOnceWith(1087, ids.a, { notes: "Baru", assignee_id: sari.id }));
        await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    });

    it("maps the assignee 422 to Pelaksana and asks before it discards a dirty card", async () => {
        vi.mocked(boards.updateCard).mockRejectedValue(new ApiClientError(422, "x", { code: "BOARD_CARD_ASSIGNEE_INVALID" }));
        await open();
        fireEvent.click(screen.getByRole("button", { name: "Siapkan server" }));
        const card = await dialog("Ubah kartu");
        type(card, /Judul/, "Lain");
        fireEvent.click(card.getByRole("button", { name: "Simpan" }));
        expect(await card.findByText("Pilih PIC atau Pendamping tiket ini.")).toBeTruthy();
        fireEvent.click(card.getByRole("button", { name: "Batal" }));
        expect(await screen.findByRole("dialog", { name: "Buang isian?" })).toBeTruthy();
    });

    it("shows a reader the card as plain text without a footer action", async () => {
        const answer = makeBoard(false);
        answer.board!.columns[0]!.cards[0] = makeCard({ notes: "Baris satu" });
        await open(answer);
        fireEvent.click(screen.getByRole("button", { name: "Siapkan server" }));
        const card = await dialog("Detail kartu");
        expect(card.getByText("Baris satu")).toBeTruthy();
        expect(card.queryByRole("textbox")).toBeNull();
        expect(card.queryByRole("button", { name: /Simpan|Batal/ })).toBeNull();
    });

    it("moves a card from the menu with the keyboard: column and position", async () => {
        vi.mocked(boards.moveCard).mockReturnValue(new Promise(() => undefined));
        await open();
        await choose("Menu kartu Siapkan server", "Pindahkan ke…");
        const move = await dialog("Pindahkan kartu");
        fireEvent.click(move.getByRole("combobox", { name: /Kolom/ }));
        fireEvent.click(await screen.findByRole("option", { name: "Selesai" }));
        fireEvent.click(move.getByRole("radio", { name: "Paling bawah" }));
        fireEvent.click(move.getByRole("button", { name: "Pindahkan" }));
        await waitFor(() => expect(boards.moveCard).toHaveBeenCalledExactlyOnceWith(1087, ids.a, { column_id: ids.done, position: 199 }));
        // The new place shows before the answer.
        expect(column("Selesai").getByRole("button", { name: "Siapkan server" })).toBeTruthy();
        // The focus follows the card to its new column.
        await waitFor(() => expect(document.activeElement).toBe(column("Selesai").getByRole("button", { name: "Menu kartu Siapkan server" })));
    });

    it("moves a card through the menu and the dialog with keys only (D-F6)", async () => {
        vi.mocked(boards.moveCard).mockReturnValue(new Promise(() => undefined));
        await open();
        const press = async (element: Element, key: string) => {
            await act(async () => { fireEvent.keyDown(element, { key }); fireEvent.keyUp(element, { key }); });
        };
        /** Tab as a browser does it: the next element of the tab order. jsdom moves no focus by itself. */
        const tabTo = async (target: Element) => {
            const scope = target.closest('[role="dialog"]')!;
            for (let step = 0; step < 20 && document.activeElement !== target; step += 1) {
                const stops = [...scope.querySelectorAll<HTMLElement>("button, input, select, textarea, a[href], [tabindex]")]
                    .filter((element) => element.tabIndex >= 0 && !element.matches(":disabled, [aria-hidden='true']"));
                const next = stops[(stops.indexOf(document.activeElement as HTMLElement) + 1) % stops.length]!;
                await act(async () => { if (fireEvent.keyDown(document.activeElement!, { key: "Tab" })) next.focus(); });
            }
            expect(document.activeElement).toBe(target);
        };
        /** Enter on a native button: a click, which jsdom does not add by itself. */
        const enter = (button: HTMLElement) => act(async () => { if (fireEvent.keyDown(button, { key: "Enter" })) button.click(); });
        screen.getByRole("button", { name: "Menu kartu Siapkan server" }).focus();
        await press(document.activeElement!, "Enter");
        const menu = await screen.findByRole("menu");
        await press(document.activeElement!, "ArrowDown");
        await waitFor(() => expect(document.activeElement?.textContent).toBe("Pindahkan ke…"));
        expect(menu.contains(document.activeElement)).toBe(true);
        await press(document.activeElement!, "Enter");

        const move = await dialog("Pindahkan kartu");
        const columns = move.getByRole("combobox", { name: /Kolom/ });
        await tabTo(columns);
        await enter(columns);
        await screen.findByRole("option", { name: "Selesai" });
        await press(document.activeElement!, "ArrowDown");
        await press(document.activeElement!, "ArrowDown");
        await press(document.activeElement!, "Enter");
        await waitFor(() => expect(columns.textContent).toContain("Selesai"));
        await waitFor(() => expect(document.activeElement).toBe(columns));

        const top = move.getByRole("radio", { name: "Paling atas" });
        await tabTo(top);
        // The radio group checks the item that takes the focus while the arrow key is still down.
        await act(async () => { fireEvent.keyDown(top, { key: "ArrowDown" }); await new Promise((resolve) => setTimeout(resolve, 10)); });
        fireEvent.keyUp(document.activeElement!, { key: "ArrowDown" });
        await waitFor(() => expect(move.getByRole("radio", { name: "Paling bawah" }).getAttribute("aria-checked")).toBe("true"));
        const submit = move.getByRole("button", { name: "Pindahkan" });
        await tabTo(submit);
        await enter(submit);
        await waitFor(() => expect(boards.moveCard).toHaveBeenCalledExactlyOnceWith(1087, ids.a, { column_id: ids.done, position: 199 }));
        await waitFor(() => expect(document.activeElement).toBe(column("Selesai").getByRole("button", { name: "Menu kartu Siapkan server" })));
    });

    it.each([
        ["keeps the focus on the card menu in the new column", () => new Promise<ResponseTicketBoardDTO>(() => {}), "Dikerjakan"],
        ["returns the focus to the card menu when the write fails", () => Promise.reject(new ApiClientError(500, "Gagal")), "Belum mulai"],
    ] as const)("after a menu move to another column, %s", async (_name, answer, ends) => {
        const { store, client } = await open();
        // The new place renders after the dialog has given the focus back to the menu of the old card.
        vi.spyOn(client, "cancelQueries").mockImplementation(() => new Promise((resolve) => setTimeout(resolve, 10)));
        let fail: () => void = () => undefined;
        // The write answers after the dialog has closed, as on a real network.
        vi.mocked(boards.moveCard).mockImplementation(() => new Promise((resolve, reject) => { fail = () => { answer().then(resolve, reject); }; }));
        await choose("Menu kartu Siapkan server", "Pindahkan ke…");
        const move = await dialog("Pindahkan kartu");
        fireEvent.click(move.getByRole("combobox", { name: /Kolom/ }));
        fireEvent.click(await screen.findByRole("option", { name: "Dikerjakan" }));
        fireEvent.click(move.getByRole("button", { name: "Pindahkan" }));
        await waitFor(() => expect(column("Dikerjakan").getByRole("button", { name: "Siapkan server" })).toBeTruthy());
        await act(async () => { await new Promise((resolve) => setTimeout(resolve, 20)); });
        const menuIn = (name: string) => column(name).getByRole("button", { name: "Menu kartu Siapkan server" });
        expect(document.activeElement).toBe(menuIn("Dikerjakan"));
        if (ends === "Dikerjakan") return;
        await act(async () => { fail(); });
        await waitFor(() => expect(store.get(errorAtom).message).toBeTruthy());
        await waitFor(() => expect(document.activeElement).toBe(menuIn(ends)));
    });

    it("moves a card to the next column with the arrow keys and keeps the focus on it", async () => {
        const { client } = await open();
        vi.spyOn(client, "cancelQueries").mockImplementation(() => new Promise((resolve) => setTimeout(resolve, 10)));
        vi.mocked(boards.moveCard).mockReturnValue(new Promise(() => undefined));
        const card = screen.getByRole("button", { name: "Siapkan server" });
        const tick = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));
        card.focus();
        fireEvent.keyDown(card, { code: "Space" });
        await tick();
        fireEvent.keyDown(card, { code: "ArrowRight" });
        await waitFor(() => expect(dragStatus()).toBe("Kartu Siapkan server berada di Dikerjakan, posisi 1 dari 1."));
        fireEvent.keyDown(card, { code: "Space" });
        await waitFor(() => expect(boards.moveCard).toHaveBeenCalledExactlyOnceWith(1087, ids.a, { column_id: ids.doing, position: 0 }));
        await act(async () => { await new Promise((resolve) => setTimeout(resolve, 20)); });
        expect(document.activeElement).toBe(column("Dikerjakan").getByRole("button", { name: "Siapkan server" }));
    });

    it("announces a keyboard drag in Indonesian and cancels it with Escape", async () => {
        await open();
        const card = screen.getByRole("button", { name: "Siapkan server" });
        card.focus();
        fireEvent.keyDown(card, { code: "Space" });
        // The browser must not click the card on the key release of a drag.
        expect(fireEvent.keyUp(card, { code: "Space" })).toBe(false);
        await waitFor(() => expect(dragStatus())
            .toMatch(/Kartu Siapkan server (diangkat dari|berada di) Belum mulai, posisi 1 dari 2\./));
        await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
        fireEvent.keyDown(document.activeElement ?? card, { code: "Escape" });
        await waitFor(() => expect(dragStatus()).toBe("Pemindahan kartu Siapkan server dibatalkan."));
        expect(boards.moveCard).not.toHaveBeenCalled();
    });

    it("cancels a card delete, then confirms it and the card is gone", async () => {
        const after = makeBoard();
        after.board!.columns[0]!.cards = after.board!.columns[0]!.cards.slice(1);
        vi.mocked(boards.deleteCard).mockResolvedValue(after);
        await open();
        await choose("Menu kartu Siapkan server", "Hapus");
        const first = await dialog("Hapus kartu Siapkan server?");
        expect(first.getByText("Kartu dihapus permanen.")).toBeTruthy();
        fireEvent.click(first.getByRole("button", { name: "Batal" }));
        await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
        expect(boards.deleteCard).not.toHaveBeenCalled();
        expect(column("Belum mulai").getByRole("button", { name: "Siapkan server" })).toBeTruthy();

        vi.mocked(boards.get).mockResolvedValue(after);
        await choose("Menu kartu Siapkan server", "Hapus");
        fireEvent.click((await dialog("Hapus kartu Siapkan server?")).getByRole("button", { name: "Hapus" }));
        await waitFor(() => expect(boards.deleteCard).toHaveBeenCalledExactlyOnceWith(1087, ids.a));
        await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
        await waitFor(() => expect(screen.queryByRole("button", { name: "Siapkan server" })).toBeNull());
    });

    it("keeps the focus on the board after the card is gone", async () => {
        const after = makeBoard();
        after.board!.columns[0]!.cards = after.board!.columns[0]!.cards.slice(1);
        vi.mocked(boards.deleteCard).mockResolvedValue(after);
        await open();
        vi.mocked(boards.get).mockResolvedValue(after);
        await choose("Menu kartu Siapkan server", "Hapus");
        fireEvent.click((await dialog("Hapus kartu Siapkan server?")).getByRole("button", { name: "Hapus" }));
        await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
        await waitFor(() => expect(document.activeElement).toBe(screen.getByTestId("board")));
    });
});

describe("columns", () => {
    it("adds a column and shows the limit in the dialog", async () => {
        vi.mocked(boards.addColumn).mockRejectedValueOnce(new ApiClientError(409, "x", { code: "BOARD_COLUMN_LIMIT" })).mockResolvedValue(makeBoard());
        await open();
        fireEvent.click(screen.getByRole("button", { name: "Kolom" }));
        const form = await dialog("Tambah kolom");
        type(form, /Nama kolom/, "Uji coba");
        fireEvent.click(form.getByRole("button", { name: "Tambah" }));
        expect(await form.findByText("Papan sudah punya 10 kolom.")).toBeTruthy();
        fireEvent.click(form.getByRole("button", { name: "Tambah" }));
        await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
        expect(boards.addColumn).toHaveBeenLastCalledWith(1087, { name: "Uji coba" });
    });

    it("renames a column and maps a used name to the field", async () => {
        vi.mocked(boards.renameColumn).mockRejectedValue(new ApiClientError(409, "x", { code: "BOARD_COLUMN_NAME_TAKEN" }));
        const { store } = await open();
        await choose("Menu kolom Dikerjakan", "Ubah nama");
        const form = await dialog("Ubah nama kolom");
        type(form, /Nama kolom/, "Selesai");
        fireEvent.click(form.getByRole("button", { name: "Simpan" }));
        expect(await form.findByText("Nama kolom sudah dipakai di papan ini.")).toBeTruthy();
        expect(boards.renameColumn).toHaveBeenCalledExactlyOnceWith(1087, ids.doing, { name: "Selesai" });
        expect(store.get(errorAtom).message).toBe("");
    });

    it("moves the done mark and the column from the menu", async () => {
        vi.mocked(boards.markDone).mockResolvedValue(makeBoard());
        vi.mocked(boards.moveColumn).mockResolvedValue(makeBoard());
        await open();
        await choose("Menu kolom Dikerjakan", "Jadikan kolom selesai");
        await waitFor(() => expect(boards.markDone).toHaveBeenCalledExactlyOnceWith(1087, ids.doing));
        await choose("Menu kolom Dikerjakan", "Geser ke kiri");
        await waitFor(() => expect(boards.moveColumn).toHaveBeenLastCalledWith(1087, ids.doing, { position: 0 }));
        await choose("Menu kolom Dikerjakan", "Geser ke kanan");
        await waitFor(() => expect(boards.moveColumn).toHaveBeenLastCalledWith(1087, ids.doing, { position: 2 }));
    });

    it("hides delete and done mark on the done column", async () => {
        await open();
        const menu = await openMenu("Menu kolom Selesai");
        expect(menu.queryByRole("menuitem", { name: "Hapus kolom" })).toBeNull();
        expect(menu.queryByRole("menuitem", { name: "Jadikan kolom selesai" })).toBeNull();
        expect(menu.getByRole("menuitem", { name: "Geser ke kanan" }).getAttribute("aria-disabled")).toBe("true");
    });

    it("confirms a column delete and toasts the not-empty refusal", async () => {
        vi.mocked(boards.deleteColumn).mockRejectedValue(new ApiClientError(409, "x", { code: "BOARD_COLUMN_NOT_EMPTY" }));
        const { store } = await open();
        await choose("Menu kolom Belum mulai", "Hapus kolom");
        const confirm = await dialog("Hapus kolom Belum mulai?");
        expect(confirm.getByText("Kolom yang kosong dihapus permanen.")).toBeTruthy();
        fireEvent.click(confirm.getByRole("button", { name: "Hapus" }));
        await waitFor(() => expect(store.get(errorAtom).message).toBe("Pindahkan semua kartu dari kolom ini dulu."));
        await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    });
});

describe("a 422 without a field detail", () => {
    const refused = new ApiClientError(422, "Data tidak valid");

    it("shows in the column dialog", async () => {
        vi.mocked(boards.addColumn).mockRejectedValue(refused);
        await open();
        fireEvent.click(screen.getByRole("button", { name: "Kolom" }));
        const add = await dialog("Tambah kolom");
        type(add, /Nama kolom/, "Uji");
        fireEvent.click(add.getByRole("button", { name: "Tambah" }));
        expect((await add.findByRole("alert")).textContent).toBe("Perubahan tidak dapat disimpan. Coba lagi.");
    });

    it("shows under the quick add input", async () => {
        vi.mocked(boards.addCard).mockRejectedValue(refused);
        await open();
        fireEvent.click(column("Dikerjakan").getByRole("button", { name: "Kartu" }));
        const input = column("Dikerjakan").getByRole("textbox", { name: "Judul kartu" });
        fireEvent.change(input, { target: { value: "Uji" } });
        fireEvent.submit(input.closest("form")!);
        expect(await column("Dikerjakan").findByText("Perubahan tidak dapat disimpan. Coba lagi.")).toBeTruthy();
        expect(input).toHaveProperty("value", "Uji");
    });
});
