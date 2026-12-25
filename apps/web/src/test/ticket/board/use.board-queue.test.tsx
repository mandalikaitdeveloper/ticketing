/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { Provider, createStore } from "jotai";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ResponseTicketBoardDTO } from "@ticketing/shared/ticket/board/board.schema";
import { ApiClientError } from "@/lib/api";
import { boardQueries } from "@/features/ticket/board/board.queries";
import * as service from "@/features/ticket/board/board.service";
import { useActionBoard, useBoard, useShownBoard } from "@/features/ticket/board/use.board";
import { ids, layout, makeBoard, makeCard } from "./board.fixture";

vi.mock("@/features/ticket/board/board.service", () => ({ get: vi.fn(), markDone: vi.fn(), moveCard: vi.fn(), moveColumn: vi.fn() }));
afterEach(() => vi.resetAllMocks());

function deferred<T>() {
    let resolve: (value: T) => void = () => undefined;
    let reject: (error: unknown) => void = () => undefined;
    const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
    return { promise, resolve, reject };
}

const refused = () => new ApiClientError(500, "Server rusak");
const renamed = (name: string): ResponseTicketBoardDTO => {
    const answer = makeBoard();
    answer.board!.columns[1]!.name = name;
    return answer;
};
/** "Siapkan server" moved to the middle column, as the screen must show it. */
const inMiddle = (name: string) => [["Belum mulai", ["Uji ekspor"]], [name, ["Siapkan server"]], ["Selesai", ["Reproduksi galat"]]];
const toMiddle = { cardId: ids.a, body: { column_id: ids.doing, position: 0 } };

async function setup() {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
    const store = createStore();
    const wrapper = ({ children }: { children: ReactNode }) => (
        <Provider store={store}><QueryClientProvider client={client}>{children}</QueryClientProvider></Provider>
    );
    vi.mocked(service.get).mockResolvedValueOnce(makeBoard());
    const hook = renderHook(() => {
        const query = useBoard(42, true);
        return { action: useActionBoard(42), shown: useShownBoard(42, query.data) };
    }, { wrapper });
    await waitFor(() => expect(hook.result.current.shown).toBeDefined());
    const shown = () => layout(hook.result.current.shown);
    const stored = () => layout(client.getQueryData(boardQueries.detail(42).queryKey));
    return { client, result: hook.result, shown, stored };
}

describe("pending moves over the server answer (A-F2, A-F3, B-F4, D-F1)", () => {
    it("keeps a queued move shown over an earlier answer, and drops only that move when it fails", async () => {
        const first = deferred<ResponseTicketBoardDTO>();
        const move = deferred<ResponseTicketBoardDTO>();
        const reload = deferred<ResponseTicketBoardDTO>();
        vi.mocked(service.markDone).mockReturnValueOnce(first.promise);
        vi.mocked(service.moveCard).mockReturnValueOnce(move.promise);
        const { result, shown, stored } = await setup();
        vi.mocked(service.get).mockReturnValue(reload.promise);
        act(() => {
            result.current.action.markDone.mutate({ columnId: ids.doing });
            result.current.action.moveCard.mutate(toMiddle);
        });
        await waitFor(() => expect(shown()).toEqual(inMiddle("Dikerjakan")));
        // Only server answers go into the cache.
        expect(stored()).toEqual(layout(makeBoard()));

        await act(async () => { first.resolve(renamed("Baru")); });
        await waitFor(() => expect(service.moveCard).toHaveBeenCalledOnce());
        expect(shown()).toEqual(inMiddle("Baru"));

        await act(async () => { move.reject(refused()); });
        await waitFor(() => expect(shown()).toEqual(layout(renamed("Baru"))));
    });

    it("shows the server board when two queued moves and the final GET fail", async () => {
        const column = deferred<ResponseTicketBoardDTO>();
        const card = deferred<ResponseTicketBoardDTO>();
        vi.mocked(service.moveColumn).mockReturnValueOnce(column.promise);
        vi.mocked(service.moveCard).mockReturnValueOnce(card.promise);
        const { result, shown } = await setup();
        vi.mocked(service.get).mockRejectedValue(refused());
        act(() => {
            result.current.action.moveColumn.mutate({ columnId: ids.done, position: 0 });
            result.current.action.moveCard.mutate(toMiddle);
        });
        await waitFor(() => expect(shown()).toEqual([["Selesai", ["Reproduksi galat"]], ["Belum mulai", ["Uji ekspor"]], ["Dikerjakan", ["Siapkan server"]]]));
        await act(async () => { column.reject(refused()); });
        await waitFor(() => expect(service.moveCard).toHaveBeenCalledOnce());
        expect(shown()).toEqual(inMiddle("Dikerjakan"));
        await act(async () => { card.reject(refused()); });
        await waitFor(() => expect(shown()).toEqual(layout(makeBoard())));
    });

    it("keeps two queued moves in place while the answers arrive one by one", async () => {
        const column = deferred<ResponseTicketBoardDTO>();
        const card = deferred<ResponseTicketBoardDTO>();
        vi.mocked(service.moveColumn).mockReturnValueOnce(column.promise);
        vi.mocked(service.moveCard).mockReturnValueOnce(card.promise);
        const { result, shown } = await setup();
        vi.mocked(service.get).mockReturnValue(new Promise(() => undefined));
        act(() => {
            result.current.action.moveColumn.mutate({ columnId: ids.done, position: 0 });
            result.current.action.moveCard.mutate(toMiddle);
        });
        const both = [["Selesai", ["Reproduksi galat"]], ["Belum mulai", ["Uji ekspor"]], ["Dikerjakan", ["Siapkan server"]]];
        await waitFor(() => expect(shown()).toEqual(both));
        const first = makeBoard();
        first.board!.columns.unshift(first.board!.columns.pop()!);
        await act(async () => { column.resolve(first); });
        await waitFor(() => expect(service.moveCard).toHaveBeenCalledOnce());
        expect(shown()).toEqual(both);
        const second = structuredClone(first);
        second.board!.columns[2]!.cards = [second.board!.columns[1]!.cards.shift()!];
        await act(async () => { card.resolve(second); });
        await waitFor(() => expect(shown()).toEqual(both));
    });

    it("keeps the change of another editor that a GET brought before the move failed", async () => {
        const move = deferred<ResponseTicketBoardDTO>();
        vi.mocked(service.moveCard).mockReturnValueOnce(move.promise);
        const { client, result, shown } = await setup();
        act(() => { result.current.action.moveCard.mutate(toMiddle); });
        await waitFor(() => expect(shown()).toEqual(inMiddle("Dikerjakan")));
        const other = makeBoard();
        other.board!.columns[2]!.cards.push(makeCard({ id: "d", title: "Dari orang lain", position: 1 }));
        vi.mocked(service.get).mockResolvedValueOnce(other).mockRejectedValue(refused());
        await act(() => client.refetchQueries({ queryKey: boardQueries.detail(42).queryKey }));
        await act(async () => { move.reject(refused()); });
        await waitFor(() => expect(shown()).toEqual(layout(other)));
    });

    it("never flashes back to the old place between the answer and the end of the write", async () => {
        const move = deferred<ResponseTicketBoardDTO>();
        vi.mocked(service.moveCard).mockReturnValueOnce(move.promise);
        const { result, shown } = await setup();
        vi.mocked(service.get).mockReturnValue(new Promise(() => undefined));
        act(() => { result.current.action.moveCard.mutate(toMiddle); });
        await waitFor(() => expect(shown()).toEqual(inMiddle("Dikerjakan")));
        const answer = makeBoard();
        answer.board!.columns[1]!.cards = [answer.board!.columns[0]!.cards.shift()!];
        const seen: unknown[] = [];
        await act(async () => {
            move.resolve(answer);
            for (let step = 0; step < 5; step += 1) {
                await new Promise((resolve) => setTimeout(resolve, 0));
                seen.push(shown());
            }
        });
        expect(seen).toEqual(Array(5).fill(inMiddle("Dikerjakan")));
    });

    it("never takes the edit right from a write answer, also when the final GET fails (R2-S-F3)", async () => {
        const move = deferred<ResponseTicketBoardDTO>();
        vi.mocked(service.moveCard).mockReturnValueOnce(move.promise);
        const { client, result } = await setup();
        act(() => { result.current.action.moveCard.mutate(toMiddle); });
        await waitFor(() => expect(service.moveCard).toHaveBeenCalledOnce());
        // The ticket is resolved by another session: this GET says read only, and the write was answered before that.
        vi.mocked(service.get).mockResolvedValueOnce(makeBoard(false)).mockRejectedValue(refused());
        await act(() => client.refetchQueries({ queryKey: boardQueries.detail(42).queryKey }));
        await waitFor(() => expect(result.current.shown?.can_edit).toBe(false));
        await act(async () => { move.resolve(makeBoard(true)); });
        await waitFor(() => expect(service.get).toHaveBeenCalledTimes(3));
        expect(result.current.shown?.can_edit).toBe(false);
    });
});
