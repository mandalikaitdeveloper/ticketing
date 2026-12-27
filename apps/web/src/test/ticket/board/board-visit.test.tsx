/** @vitest-environment jsdom */
import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import { act, renderHook, screen, waitFor } from "@testing-library/react";
import { Provider, createStore } from "jotai";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ResponseTicketBoardDTO } from "@ticketing/shared/ticket/board/board.schema";
import { boardQueries } from "@/features/ticket/board/board.queries";
import * as boards from "@/features/ticket/board/board.service";
import { useActionBoard, useBoard } from "@/features/ticket/board/use.board";
import { ApiClientError } from "@/lib/api";
import { ids, makeBoard } from "./board.fixture";
import { boardTab, deferred, newClient, open, pause, prepareTicket, setup } from "./board.harness";

vi.mock("@tanstack/react-router", async (importOriginal) => ({
    ...await importOriginal<typeof import("@tanstack/react-router")>(),
    Link: ({ children }: { children: React.ReactNode }) => <a href="/">{children}</a>,
}));
vi.mock("@/features/ticket/ticket.service", () => ({ detail: vi.fn(), changes: vi.fn() }));
vi.mock("@/features/ticket/reply/reply.service", () => ({ list: vi.fn() }));
vi.mock("@/features/ticket/board/board.service", () => ({ get: vi.fn(), moveCard: vi.fn() }));

beforeEach(() => prepareTicket());
afterEach(() => { vi.resetAllMocks(); vi.unstubAllGlobals(); });

const notFound = new ApiClientError(404, "Tiket tidak ditemukan");

/** A first visit that starts a card move and leaves while the write is in flight. */
async function leaveWithMove() {
    const write = deferred<ResponseTicketBoardDTO>();
    vi.mocked(boards.moveCard).mockReturnValue(write.promise);
    const client = newClient();
    const first = await open(makeBoard(), { client });
    const wrapper = ({ children }: { children: ReactNode }) => (
        <Provider store={createStore()}><QueryClientProvider client={client}>{children}</QueryClientProvider></Provider>
    );
    const writer = renderHook(() => ({ query: useBoard(1087, false), action: useActionBoard(1087) }), { wrapper });
    act(() => { writer.result.current.action.moveCard.mutate({ cardId: ids.a, body: { column_id: ids.doing, position: 0 } }); });
    await waitFor(() => expect(boards.moveCard).toHaveBeenCalledOnce());
    first.unmount();
    await pause(5);
    return { client, write };
}

async function reopen(client: QueryClient) {
    const get = deferred<ResponseTicketBoardDTO>();
    vi.mocked(boards.get).mockReset().mockReturnValue(get.promise);
    setup({ client });
    await screen.findByRole("tab", { name: "Deskripsi" });
    await waitFor(() => expect(boards.get).toHaveBeenCalled());
    return get;
}

const hidden = () => {
    expect(boardTab()).toBeNull();
    expect(screen.queryByRole("button", { name: "Siapkan server" })).toBeNull();
};

describe("a write of an earlier visit (A-F1, B-F5, C-F1)", () => {
    it.each([
        ["succeeds", (write: ReturnType<typeof deferred<ResponseTicketBoardDTO>>) => write.resolve(makeBoard())],
        ["fails", (write: ReturnType<typeof deferred<ResponseTicketBoardDTO>>) => write.reject(new ApiClientError(500, "Gagal"))],
    ])("shows no board before the GET of this visit answers, when it %s", async (_name, settle) => {
        const { client, write } = await leaveWithMove();
        const get = await reopen(client);
        hidden();
        await act(async () => { settle(write); });
        await pause(10);
        hidden();
        await act(async () => { get.reject(notFound); });
        await pause(10);
        hidden();
    });

    it.each([
        ["succeeds", (write: ReturnType<typeof deferred<ResponseTicketBoardDTO>>) => write.resolve(makeBoard())],
        ["fails", (write: ReturnType<typeof deferred<ResponseTicketBoardDTO>>) => write.reject(new ApiClientError(500, "Gagal"))],
    ])("never clears the 404 of this visit, when it %s", async (_name, settle) => {
        const { client, write } = await leaveWithMove();
        const get = await reopen(client);
        await act(async () => { get.reject(notFound); });
        await pause(10);
        hidden();
        // The reload after the write stays open, so only the write answer can change the cache.
        vi.mocked(boards.get).mockReturnValue(new Promise(() => undefined));
        await act(async () => { settle(write); });
        await pause(10);
        hidden();
    });
});

describe("a denied read during one visit (R2-S-F1)", () => {
    it("stays hidden through a later failed GET and a late write, until a GET answers 200", async () => {
        const { client, write } = await leaveWithMove();
        const get = await reopen(client);
        await act(async () => { get.resolve(makeBoard()); });
        await screen.findByRole("tab", { name: "Papan" });
        const read = async (answer: Promise<ResponseTicketBoardDTO>) => {
            vi.mocked(boards.get).mockReturnValueOnce(answer);
            await act(() => client.refetchQueries({ queryKey: boardQueries.detail(1087).queryKey }));
            await pause(10);
        };
        await read(Promise.reject(notFound));
        hidden();
        await read(Promise.reject(new ApiClientError(500, "Server rusak")));
        hidden();
        // The reload after the write stays open, so only the write answer can change the cache.
        vi.mocked(boards.get).mockReturnValue(new Promise(() => undefined));
        await act(async () => { write.resolve(makeBoard()); });
        await pause(10);
        hidden();
        await read(Promise.resolve(makeBoard()));
        expect(boardTab()).not.toBeNull();
    });
});
