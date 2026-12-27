/** @vitest-environment jsdom */
import { focusManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { Provider, createStore } from "jotai";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ResponseTicketBoardDTO } from "@ticketing/shared/ticket/board/board.schema";
import { ApiClientError } from "@/lib/api";
import { errorAtom, notificationAtom } from "@/shared/store";
import { TICKET_KEY } from "@/features/ticket/ticket.queries";
import { boardQueries } from "@/features/ticket/board/board.queries";
import * as service from "@/features/ticket/board/board.service";
import { useActionBoard, useBoard, useFormBoardCard, useFormBoardColumn, useShownBoard } from "@/features/ticket/board/use.board";
import { cached, ids, layout, makeBoard } from "./board.fixture";

vi.mock("@/features/ticket/board/board.service", () => ({
    get: vi.fn(), create: vi.fn(), addColumn: vi.fn(), renameColumn: vi.fn(), moveColumn: vi.fn(), markDone: vi.fn(),
    deleteColumn: vi.fn(), addCard: vi.fn(), updateCard: vi.fn(), moveCard: vi.fn(), deleteCard: vi.fn(),
}));
// Unmount first: a mounted observer of an earlier test would answer the focus reset with a request.
afterEach(() => { cleanup(); vi.resetAllMocks(); focusManager.setFocused(undefined); });

function setup() {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
    const store = createStore();
    const wrapper = ({ children }: { children: ReactNode }) => (
        <Provider store={store}><QueryClientProvider client={client}>{children}</QueryClientProvider></Provider>
    );
    return { client, store, wrapper, invalidate: vi.spyOn(client, "invalidateQueries") };
}

function deferred<T>() {
    let resolve: (value: T) => void = () => undefined;
    let reject: (error: unknown) => void = () => undefined;
    const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
    return { promise, resolve, reject };
}

const KEY = () => boardQueries.detail(42).queryKey;
const named = (name: string): ResponseTicketBoardDTO => {
    const answer = makeBoard();
    answer.board!.columns[1]!.name = name;
    return answer;
};
const secondName = (answer: ResponseTicketBoardDTO | null | undefined) => answer?.board?.columns[1]?.name;

describe("board query", () => {
    it("lives under the ticket root and sends no request without a read key", async () => {
        const { wrapper } = setup();
        expect(KEY()).toEqual([TICKET_KEY, "board", 42]);
        const { result } = renderHook(() => useBoard(42, false), { wrapper });
        await act(async () => {});
        expect(service.get).not.toHaveBeenCalled();
        expect(result.current.fetchStatus).toBe("idle");
    });

    it("asks again on every mount and on window focus", () => {
        expect(boardQueries.detail(42)).toMatchObject({ refetchOnMount: "always", refetchOnWindowFocus: true });
    });

    const focus = () => act(async () => { focusManager.setFocused(false); focusManager.setFocused(true); });

    it("sends no request on a window focus within 30 s of a board answer", async () => {
        const { wrapper } = setup();
        vi.mocked(service.get).mockResolvedValue(makeBoard());
        const { result } = renderHook(() => useBoard(42, true), { wrapper });
        await waitFor(() => expect(result.current.data).toBeTruthy());
        await focus();
        expect(service.get).toHaveBeenCalledOnce();
    });

    it.each([
        ["a 403", new ApiClientError(403, "Ditolak")],
        ["a 404", new ApiClientError(404, "Tiket tidak ditemukan")],
        ["a 500", new ApiClientError(500, "Server rusak")],
        ["a network failure", new TypeError("Failed to fetch")],
    ])("asks again on a window focus right after %s, and a 200 brings the board back (ui.md)", async (_name, refusal) => {
        const { wrapper } = setup();
        vi.mocked(service.get).mockRejectedValueOnce(refusal).mockResolvedValue(makeBoard());
        const { result } = renderHook(() => useBoard(42, true), { wrapper });
        await waitFor(() => expect(result.current.isFetched).toBe(true));
        expect(result.current.data).toBeFalsy();
        await focus();
        await waitFor(() => expect(layout(result.current.data)).toEqual(layout(makeBoard())));
        expect(service.get).toHaveBeenCalledTimes(2);
    });

    // A refused read is always stale, so a second observer must not turn that into a request loop.
    it("sends one request for each new observer and each focus after a refused read", async () => {
        const { wrapper } = setup();
        vi.mocked(service.get).mockRejectedValue(new ApiClientError(403, "Ditolak"));
        const page = renderHook(() => useBoard(42, true), { wrapper });
        await waitFor(() => expect(page.result.current.data).toBeNull());
        expect(service.get).toHaveBeenCalledOnce();
        const resolveDialog = renderHook(() => useBoard(42, true), { wrapper });
        await waitFor(() => expect(resolveDialog.result.current.isFetching).toBe(false));
        await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
        expect(service.get).toHaveBeenCalledTimes(2);
        await focus();
        await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
        expect(service.get).toHaveBeenCalledTimes(3);
    });

    it("refetches on a new mount although the cache holds a fresh answer", async () => {
        const { client, wrapper } = setup();
        client.setQueryData(KEY(), cached());
        vi.mocked(service.get).mockResolvedValue(named("Baru"));
        const { result } = renderHook(() => useBoard(42, true), { wrapper });
        await waitFor(() => expect(secondName(result.current.data)).toBe("Baru"));
        expect(service.get).toHaveBeenCalledExactlyOnceWith(42);
    });
});

describe("board mutations", () => {
    it("run one at a time in one scope, keep the last answer over a delayed GET, and invalidate once", async () => {
        const { client, wrapper, invalidate } = setup();
        const delayedGet = deferred<ResponseTicketBoardDTO>();
        vi.mocked(service.get).mockResolvedValueOnce(makeBoard());
        const first = deferred<ResponseTicketBoardDTO>();
        const second = deferred<ResponseTicketBoardDTO>();
        vi.mocked(service.addColumn).mockReturnValueOnce(first.promise);
        vi.mocked(service.addCard).mockReturnValueOnce(second.promise);
        const { result } = renderHook(() => ({ query: useBoard(42, true), column: useFormBoardColumn(42), card: useFormBoardCard(42) }), { wrapper });
        await waitFor(() => expect(result.current.query.data).toBeDefined());

        // A GET that runs when the write starts, and one that starts between the two writes.
        vi.mocked(service.get).mockReturnValueOnce(delayedGet.promise);
        act(() => { void client.refetchQueries({ queryKey: KEY() }); });
        act(() => {
            result.current.column.add.mutate({ name: "Uji" });
            result.current.card.add.mutate({ column_id: ids.todo, title: "Baru" });
        });
        await waitFor(() => expect(service.addColumn).toHaveBeenCalledOnce());
        expect(service.addCard).not.toHaveBeenCalled();
        expect(client.getMutationCache().getAll().map((mutation) => mutation.options.scope?.id)).toEqual(["board-42", "board-42"]);

        await act(async () => { first.resolve(named("Jawaban 1")); });
        await waitFor(() => expect(service.addCard).toHaveBeenCalledOnce());
        expect(invalidate).not.toHaveBeenCalled();

        const between = deferred<ResponseTicketBoardDTO>();
        // The final reload stays open, so only the answer of the last write can give the expected name (D-F1).
        vi.mocked(service.get).mockReturnValueOnce(between.promise).mockReturnValue(new Promise(() => undefined));
        act(() => { void client.refetchQueries({ queryKey: KEY() }); });
        await act(async () => { second.resolve(named("Jawaban 2")); });
        await waitFor(() => expect(invalidate).toHaveBeenCalledOnce());
        await act(async () => { delayedGet.resolve(named("Usang")); between.resolve(named("Usang")); });

        expect(secondName(client.getQueryData(KEY()))).toBe("Jawaban 2");
        expect(invalidate.mock.calls).toEqual([[{ queryKey: KEY(), exact: true, type: "all" }]]);
    });

    it("invalidates once after the queue settles also when one write fails", async () => {
        const { store, wrapper, invalidate } = setup();
        const first = deferred<ResponseTicketBoardDTO>();
        const second = deferred<ResponseTicketBoardDTO>();
        vi.mocked(service.deleteCard).mockReturnValueOnce(first.promise);
        vi.mocked(service.markDone).mockReturnValueOnce(second.promise);
        const { result } = renderHook(() => useActionBoard(42), { wrapper });
        act(() => {
            result.current.deleteCard.mutate({ cardId: ids.a });
            result.current.markDone.mutate({ columnId: ids.doing });
        });
        await act(async () => { first.reject(new ApiClientError(500, "Server rusak")); });
        await waitFor(() => expect(service.markDone).toHaveBeenCalledOnce());
        expect(invalidate).not.toHaveBeenCalled();
        expect(store.get(errorAtom).message).toBe("Server rusak");
        await act(async () => { second.resolve(makeBoard()); });
        await waitFor(() => expect(invalidate).toHaveBeenCalledOnce());
    });

    it.each([
        ["BOARD_READ_ONLY", 409],
        ["BOARD_EDIT_FORBIDDEN", 403],
    ])("turns editing off after %s until a GET answers, also when the reload fails", async (code, status) => {
        const { client, wrapper } = setup();
        vi.mocked(service.get).mockResolvedValueOnce(makeBoard());
        const { result } = renderHook(() => ({ query: useBoard(42, true), action: useActionBoard(42) }), { wrapper });
        await waitFor(() => expect(result.current.query.data?.can_edit).toBe(true));

        const reload = deferred<ResponseTicketBoardDTO>();
        vi.mocked(service.get).mockReturnValueOnce(reload.promise);
        vi.mocked(service.markDone).mockRejectedValueOnce(new ApiClientError(status, "x", { code }));
        await act(async () => { result.current.action.markDone.mutate({ columnId: ids.doing }); });
        await waitFor(() => expect(result.current.query.data?.can_edit).toBe(false));

        await act(async () => { reload.reject(new ApiClientError(500, "Server rusak")); });
        await waitFor(() => expect(client.getQueryState(KEY())?.status).toBe("error"));
        expect(result.current.query.data?.can_edit).toBe(false);

        // Only a GET answer gives the right back.
        vi.mocked(service.get).mockResolvedValueOnce(makeBoard());
        await act(async () => { await client.refetchQueries({ queryKey: KEY() }); });
        await waitFor(() => expect(result.current.query.data?.can_edit).toBe(true));
    });

    it("drops a GET that started before a refused write, also with a second write in the queue and a failed reload", async () => {
        const { client, wrapper } = setup();
        vi.mocked(service.get).mockResolvedValueOnce(makeBoard());
        const { result } = renderHook(() => ({ query: useBoard(42, true), action: useActionBoard(42) }), { wrapper });
        await waitFor(() => expect(result.current.query.data?.can_edit).toBe(true));

        const stale = deferred<ResponseTicketBoardDTO>();
        const first = deferred<ResponseTicketBoardDTO>();
        const second = deferred<ResponseTicketBoardDTO>();
        vi.mocked(service.markDone).mockReturnValueOnce(first.promise);
        vi.mocked(service.deleteCard).mockReturnValueOnce(second.promise);
        act(() => {
            result.current.action.markDone.mutate({ columnId: ids.doing });
            result.current.action.deleteCard.mutate({ cardId: ids.a });
        });
        await waitFor(() => expect(service.markDone).toHaveBeenCalledOnce());
        // A GET (window focus) starts while the first write runs; it reads the board while the right still held.
        vi.mocked(service.get).mockReturnValueOnce(stale.promise);
        act(() => { void client.refetchQueries({ queryKey: KEY() }); });
        await act(async () => { first.reject(new ApiClientError(409, "x", { code: "BOARD_READ_ONLY" })); });
        await waitFor(() => expect(client.getQueryData<{ can_edit: boolean }>(KEY())?.can_edit).toBe(false));
        await act(async () => { stale.resolve(makeBoard()); });
        expect(client.getQueryData<{ can_edit: boolean }>(KEY())?.can_edit).toBe(false);

        vi.mocked(service.get).mockRejectedValueOnce(new ApiClientError(500, "Server rusak"));
        await act(async () => { second.reject(new ApiClientError(500, "Server rusak")); });
        await waitFor(() => expect(client.getQueryState(KEY())?.status).toBe("error"));
        expect(client.getQueryData<{ can_edit: boolean }>(KEY())?.can_edit).toBe(false);
    });

    it("keeps the fact of a failed GET when a refused write turns editing off", async () => {
        const { client, wrapper } = setup();
        vi.mocked(service.get).mockResolvedValueOnce(makeBoard());
        const { result } = renderHook(() => ({ query: useBoard(42, true), action: useActionBoard(42) }), { wrapper });
        await waitFor(() => expect(result.current.query.data?.can_edit).toBe(true));
        vi.mocked(service.get).mockRejectedValueOnce(new ApiClientError(500, "Server rusak"));
        await act(async () => { await client.refetchQueries({ queryKey: KEY() }); });
        expect(client.getQueryState(KEY())?.status).toBe("error");

        // The reload after the refused write stays open, so only the refusal writes the cache.
        vi.mocked(service.get).mockReturnValue(new Promise(() => undefined));
        vi.mocked(service.markDone).mockRejectedValueOnce(new ApiClientError(409, "x", { code: "BOARD_READ_ONLY" }));
        await act(async () => { result.current.action.markDone.mutate({ columnId: ids.doing }); });
        await waitFor(() => expect(client.getQueryData<{ can_edit: boolean }>(KEY())?.can_edit).toBe(false));
        expect(client.getQueryData<{ readFailed?: boolean; editRefused?: string }>(KEY())).toMatchObject({ readFailed: true, editRefused: "BOARD_READ_ONLY" });
    });

    const useShownActions = () => {
        const query = useBoard(42, true);
        return { query, action: useActionBoard(42), shown: useShownBoard(42, query.data) };
    };

    it("shows a card move at once and the server board when the write fails", async () => {
        const { client, store, wrapper, invalidate } = setup();
        vi.mocked(service.get).mockResolvedValue(makeBoard());
        const write = deferred<ResponseTicketBoardDTO>();
        vi.mocked(service.moveCard).mockReturnValueOnce(write.promise);
        const { result } = renderHook(useShownActions, { wrapper });
        await waitFor(() => expect(result.current.shown).toBeDefined());
        act(() => { result.current.action.moveCard.mutate({ cardId: ids.a, body: { column_id: ids.done, position: 0 } }); });
        await waitFor(() => expect(layout(result.current.shown)).toEqual([
            ["Belum mulai", ["Uji ekspor"]], ["Dikerjakan", []], ["Selesai", ["Siapkan server", "Reproduksi galat"]],
        ]));
        expect(result.current.shown?.board?.progress).toEqual({ done: 2, total: 3 });
        expect(layout(client.getQueryData(KEY()))).toEqual(layout(makeBoard()));

        await act(async () => { write.reject(new ApiClientError(500, "Server rusak")); });
        await waitFor(() => expect(invalidate).toHaveBeenCalledOnce());
        await waitFor(() => expect(layout(result.current.shown)).toEqual(layout(makeBoard())));
        expect(store.get(errorAtom).message).toBe("Server rusak");
    });

    it("cancels a running GET at the start of a write and again before the answer", async () => {
        const { client, wrapper } = setup();
        const stale = deferred<ResponseTicketBoardDTO>();
        const write = deferred<ResponseTicketBoardDTO>();
        vi.mocked(service.get).mockResolvedValueOnce(makeBoard()).mockReturnValueOnce(stale.promise).mockResolvedValue(named("Jawaban"));
        vi.mocked(service.moveCard).mockReturnValueOnce(write.promise);
        const { result } = renderHook(useShownActions, { wrapper });
        await waitFor(() => expect(result.current.query.data).toBeDefined());
        act(() => { void client.refetchQueries({ queryKey: KEY() }); });
        const cancel = vi.spyOn(client, "cancelQueries");

        act(() => { result.current.action.moveCard.mutate({ cardId: ids.a, body: { column_id: ids.doing, position: 0 } }); });
        await waitFor(() => expect(layout(result.current.shown)?.[1]).toEqual(["Dikerjakan", ["Siapkan server"]]));
        await act(async () => { stale.resolve(named("Usang")); });
        expect(secondName(client.getQueryData(KEY()))).toBe("Dikerjakan");
        expect(cancel.mock.calls).toEqual([[{ queryKey: KEY(), exact: true }]]);

        await act(async () => { write.resolve(named("Jawaban")); });
        await waitFor(() => expect(cancel.mock.calls.filter(([filters]) => filters?.exact)).toHaveLength(2));
        expect(secondName(client.getQueryData(KEY()))).toBe("Jawaban");
    });

    it("shows a column move at once", async () => {
        const { wrapper } = setup();
        vi.mocked(service.get).mockResolvedValue(makeBoard());
        vi.mocked(service.moveColumn).mockReturnValueOnce(deferred<ResponseTicketBoardDTO>().promise);
        const { result } = renderHook(useShownActions, { wrapper });
        await waitFor(() => expect(result.current.shown).toBeDefined());
        act(() => { result.current.action.moveColumn.mutate({ columnId: ids.done, position: 0 }); });
        await waitFor(() => expect(result.current.shown?.board?.columns.map((column) => [column.name, column.position]))
            .toEqual([["Selesai", 0], ["Belum mulai", 1], ["Dikerjakan", 2]]));
    });

    it("sends each write to its endpoint and toasts only the listed successes", async () => {
        const { store, wrapper } = setup();
        for (const write of [service.create, service.moveColumn, service.markDone, service.deleteColumn, service.moveCard, service.deleteCard,
            service.addColumn, service.renameColumn, service.addCard, service.updateCard]) vi.mocked(write).mockResolvedValue(makeBoard());
        const { result } = renderHook(() => ({ action: useActionBoard(42), column: useFormBoardColumn(42), card: useFormBoardCard(42) }), { wrapper });
        const toast = async (run: () => Promise<unknown>) => {
            store.set(notificationAtom, { title: "", message: "" });
            await act(run);
            return store.get(notificationAtom).message;
        };

        expect(await toast(() => result.current.action.create.mutateAsync())).toBe("");
        expect(await toast(() => result.current.column.add.mutateAsync({ name: "Uji" }))).toBe("Kolom ditambahkan.");
        expect(await toast(() => result.current.column.rename.mutateAsync({ columnId: ids.todo, body: { name: "R" } }))).toBe("");
        expect(await toast(() => result.current.action.moveColumn.mutateAsync({ columnId: ids.todo, position: 1 }))).toBe("");
        expect(await toast(() => result.current.action.markDone.mutateAsync({ columnId: ids.doing }))).toBe("");
        expect(await toast(() => result.current.action.deleteColumn.mutateAsync({ columnId: ids.doing }))).toBe("Kolom dihapus.");
        expect(await toast(() => result.current.card.add.mutateAsync({ column_id: ids.todo, title: "K" }))).toBe("Kartu ditambahkan.");
        expect(await toast(() => result.current.card.update.mutateAsync({ cardId: ids.a, body: { notes: "n" } }))).toBe("Kartu disimpan.");
        expect(await toast(() => result.current.action.moveCard.mutateAsync({ cardId: ids.a, body: { column_id: ids.doing, position: 0 } }))).toBe("");
        expect(await toast(() => result.current.action.deleteCard.mutateAsync({ cardId: ids.a }))).toBe("Kartu dihapus.");

        expect(service.create).toHaveBeenCalledExactlyOnceWith(42);
        expect(service.addColumn).toHaveBeenCalledExactlyOnceWith(42, { name: "Uji" });
        expect(service.renameColumn).toHaveBeenCalledExactlyOnceWith(42, ids.todo, { name: "R" });
        expect(service.moveColumn).toHaveBeenCalledExactlyOnceWith(42, ids.todo, { position: 1 });
        expect(service.markDone).toHaveBeenCalledExactlyOnceWith(42, ids.doing);
        expect(service.deleteColumn).toHaveBeenCalledExactlyOnceWith(42, ids.doing);
        expect(service.addCard).toHaveBeenCalledExactlyOnceWith(42, { column_id: ids.todo, title: "K" });
        expect(service.updateCard).toHaveBeenCalledExactlyOnceWith(42, ids.a, { notes: "n" });
        expect(service.moveCard).toHaveBeenCalledExactlyOnceWith(42, ids.a, { column_id: ids.doing, position: 0 });
        expect(service.deleteCard).toHaveBeenCalledExactlyOnceWith(42, ids.a);
    });

    it.each([
        [new ApiClientError(404, "x", { code: "BOARD_CARD_NOT_FOUND" }), "Kartu atau kolom sudah tidak ada. Papan dimuat ulang."],
        [new ApiClientError(404, "x", { code: "BOARD_COLUMN_NOT_FOUND" }), "Kartu atau kolom sudah tidak ada. Papan dimuat ulang."],
        [new ApiClientError(404, "x", { code: "BOARD_NOT_FOUND" }), "Papan belum dibuat. Papan dimuat ulang."],
        [new ApiClientError(404, "x", { code: "TICKET_NOT_FOUND" }), "Tiket tidak ditemukan atau Anda tidak punya akses lagi."],
        [new ApiClientError(409, "x", { code: "BOARD_READ_ONLY" }), "Tiket tidak aktif lagi. Papan sekarang hanya bisa dibaca."],
        [new ApiClientError(409, "x", { code: "BOARD_COLUMN_NOT_EMPTY" }), "Pindahkan semua kartu dari kolom ini dulu."],
    ])("toasts the screen text for %s and reloads the board", async (error, message) => {
        const { store, wrapper, invalidate } = setup();
        vi.mocked(service.deleteColumn).mockRejectedValueOnce(error);
        const { result } = renderHook(() => useActionBoard(42), { wrapper });
        await act(() => result.current.deleteColumn.mutateAsync({ columnId: ids.doing }).catch(() => undefined));
        expect(store.get(errorAtom).message).toBe(message);
        expect(invalidate.mock.calls).toEqual([[{ queryKey: KEY(), exact: true, type: "all" }]]);
    });

    it("leaves the errors that a form shows in place without a toast", async () => {
        const { store, wrapper } = setup();
        vi.mocked(service.addColumn).mockRejectedValueOnce(new ApiClientError(409, "x", { code: "BOARD_COLUMN_NAME_TAKEN" }));
        vi.mocked(service.addCard).mockRejectedValueOnce(new ApiClientError(422, "x", { details: [{ path: "title", message: "m" }] }));
        vi.mocked(service.updateCard).mockRejectedValueOnce(new ApiClientError(422, "x", { code: "BOARD_CARD_ASSIGNEE_INVALID" }));
        const { result } = renderHook(() => ({ column: useFormBoardColumn(42), card: useFormBoardCard(42) }), { wrapper });
        await act(() => result.current.column.add.mutateAsync({ name: "Uji" }).catch(() => undefined));
        await act(() => result.current.card.add.mutateAsync({ column_id: ids.todo, title: "K" }).catch(() => undefined));
        await act(() => result.current.card.update.mutateAsync({ cardId: ids.a, body: { notes: "n" } }).catch(() => undefined));
        expect(store.get(errorAtom).message).toBe("");
    });
});
