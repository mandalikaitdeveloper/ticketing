/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import { createStore, Provider } from "jotai";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ResponseTicketBoardDTO } from "@ticketing/shared/ticket/board/board.schema";
import { boardQueries } from "@/features/ticket/board/board.queries";
import * as boards from "@/features/ticket/board/board.service";
import { useActionBoard } from "@/features/ticket/board/use.board";
import { ResolveDialog } from "@/features/ticket/work/components/resolve-dialog";
import * as work from "@/features/ticket/work/work.service";
import { ApiClientError } from "@/lib/api";
import { PERMISSIONS } from "@/shared/permissions";
import { cached, ids, makeBoard } from "@/test/ticket/board/board.fixture";
import { assignmentStore, makeTicket, stubFormObservers } from "@/test/ticket/ticket.fixture";

vi.mock("@/features/ticket/work/work.service", () => ({ resolve: vi.fn() }));
vi.mock("@/features/ticket/board/board.service", () => ({ get: vi.fn(), moveCard: vi.fn() }));

beforeEach(() => { stubFormObservers(); });
afterEach(() => { vi.resetAllMocks(); vi.unstubAllGlobals(); });

const K = PERMISSIONS.ticketing;
const ticket = makeTicket({ version: 4, status: "in_progress" });
const warning = /kartu di papan belum selesai/;

function setup(permissions: string[] = [K.ticketReadAssigned, K.ticketWork], client = new QueryClient({ defaultOptions: { queries: { retry: false } } })) {
    const onClose = vi.fn();
    render(<Provider store={assignmentStore(permissions)}><QueryClientProvider client={client}>
        <ResolveDialog ticket={ticket} onClose={onClose} />
    </QueryClientProvider></Provider>);
    return onClose;
}

async function resolveTicket(onClose: ReturnType<typeof vi.fn>) {
    vi.mocked(work.resolve).mockResolvedValueOnce({ ...ticket, status: "resolved", version: 5, replayed: false });
    fireEvent.change(screen.getByRole("textbox", { name: /Solusi/ }), { target: { value: "Driver diperbarui." } });
    fireEvent.click(screen.getByRole("button", { name: "Tandai Selesai" }));
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
    expect(work.resolve).toHaveBeenCalledOnce();
}

describe("open card warning in the resolve dialog", () => {
    it("shows the count above the solution field and still resolves (AC35)", async () => {
        vi.mocked(boards.get).mockResolvedValue(makeBoard());
        const onClose = setup();
        const alert = await screen.findByText("2 kartu di papan belum selesai. Tiket tetap bisa ditandai selesai.");
        expect(boards.get).toHaveBeenCalledExactlyOnceWith(ticket.number);
        const field = screen.getByRole("textbox", { name: /Solusi/ });
        expect(alert.compareDocumentPosition(field) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        await resolveTicket(onClose);
    });

    it.each([
        ["every card is done", { can_edit: true, board: { ...makeBoard().board!, progress: { done: 3, total: 3 } } }],
        ["the ticket has no board", { can_edit: true, board: null }],
    ] as [string, ResponseTicketBoardDTO][])("shows no Alert when %s (AC36)", async (_name, answer) => {
        vi.mocked(boards.get).mockResolvedValue(answer);
        setup();
        await waitFor(() => expect(boards.get).toHaveBeenCalled());
        await act(async () => {});
        expect(screen.queryByText(warning)).toBeNull();
    });

    it("shows no Alert after a failed read, also with a cached count, and does not block", async () => {
        const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
        client.setQueryData(boardQueries.detail(ticket.number).queryKey, cached(), { updatedAt: Date.now() - 60_000 });
        vi.mocked(boards.get).mockRejectedValue(new ApiClientError(500, "Server rusak"));
        const onClose = setup(undefined, client);
        await waitFor(() => expect(boards.get).toHaveBeenCalled());
        await act(async () => {});
        expect(screen.queryByText(warning)).toBeNull();
        await resolveTicket(onClose);
    });

    it("reads the board of a PIC who holds read-all", async () => {
        vi.mocked(boards.get).mockResolvedValue(makeBoard());
        setup([K.ticketReadAll, K.ticketWork]);
        expect(await screen.findByText(warning)).toBeTruthy();
    });

    it("sends no board request for a PIC without an IT read key, who still resolves", async () => {
        vi.mocked(boards.get).mockResolvedValue(makeBoard());
        const onClose = setup([K.ticketWork]);
        await resolveTicket(onClose);
        expect(boards.get).not.toHaveBeenCalled();
    });

    /** An answer that no GET of these tests gives: it would show "7 kartu". */
    const written = () => {
        const answer = makeBoard();
        answer.board!.progress = { done: 1, total: 8 };
        return answer;
    };
    /** A card move that succeeds while the dialog is open. */
    const writeWhileOpen = async (client: QueryClient) => {
        const answer = written();
        vi.mocked(boards.moveCard).mockResolvedValue(answer);
        const wrapper = ({ children }: { children: ReactNode }) => (
            <Provider store={createStore()}><QueryClientProvider client={client}>{children}</QueryClientProvider></Provider>
        );
        const writer = renderHook(() => useActionBoard(ticket.number), { wrapper });
        await act(async () => {
            await expect(writer.result.current.moveCard.mutateAsync({ cardId: ids.a, body: { column_id: ids.doing, position: 0 } }))
                .resolves.toBe(answer);
            await new Promise((resolve) => setTimeout(resolve, 10));
        });
    };
    const cachedClient = () => {
        const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
        client.setQueryData(boardQueries.detail(ticket.number).queryKey, cached(), { updatedAt: Date.now() - 60_000 });
        return client;
    };

    it("shows no cached count while the GET of this opening is pending, or after it fails (D-F7)", async () => {
        let fail: (error: unknown) => void = () => undefined;
        vi.mocked(boards.get).mockReturnValue(new Promise((_resolve, reject) => { fail = reject; }));
        const onClose = setup(undefined, cachedClient());
        await waitFor(() => expect(boards.get).toHaveBeenCalled());
        expect(screen.queryByText(warning)).toBeNull();
        expect(screen.getByRole("button", { name: "Tandai Selesai" })).toHaveProperty("disabled", false);
        await act(async () => { fail(new ApiClientError(500, "Server rusak")); });
        expect(screen.queryByText(warning)).toBeNull();
        await resolveTicket(onClose);
    });

    it("never counts a write answer that arrives before the GET of this opening (C-F2)", async () => {
        const client = cachedClient();
        // The GET of the opening and the reload after the write stay open.
        vi.mocked(boards.get).mockReturnValue(new Promise(() => undefined));
        setup(undefined, client);
        await waitFor(() => expect(boards.get).toHaveBeenCalled());
        await writeWhileOpen(client);
        // The answer is in the cache, so the dialog had the chance to show its count.
        expect(client.getQueryData(boardQueries.detail(ticket.number).queryKey)).toMatchObject({ board: { progress: written().board!.progress } });
        expect(screen.queryByText(warning)).toBeNull();
    });

    it("shows no count after a failed read until a GET answers 200, also when a write answers in between (R2-S-F2)", async () => {
        const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
        const { queryKey } = boardQueries.detail(ticket.number);
        let answer: (value: ResponseTicketBoardDTO) => void = () => undefined;
        vi.mocked(boards.get).mockResolvedValueOnce(makeBoard()).mockRejectedValueOnce(new ApiClientError(500, "Server rusak"))
            .mockReturnValue(new Promise((resolve) => { answer = resolve; }));
        setup(undefined, client);
        expect(await screen.findByText(warning)).toBeTruthy();
        await act(() => client.refetchQueries({ queryKey }));
        await waitFor(() => expect(screen.queryByText(warning)).toBeNull());
        await writeWhileOpen(client);
        expect(client.getQueryData(queryKey)).toMatchObject({ board: { progress: written().board!.progress } });
        expect(screen.queryByText(warning)).toBeNull();
        // A second write answer keeps it hidden too.
        await writeWhileOpen(client);
        expect(screen.queryByText(warning)).toBeNull();
        const next = makeBoard();
        next.board!.progress = { done: 1, total: 6 };
        await act(async () => { answer(next); });
        expect(await screen.findByText(/^5 kartu di papan belum selesai/)).toBeTruthy();
    });

    it("never counts a write answer after a 404 of the GET (C-F2)", async () => {
        const client = cachedClient();
        vi.mocked(boards.get).mockRejectedValueOnce(new ApiClientError(404, "Tiket tidak ditemukan")).mockReturnValue(new Promise(() => undefined));
        setup(undefined, client);
        await waitFor(() => expect(client.getQueryData(boardQueries.detail(ticket.number).queryKey)).toBeNull());
        await writeWhileOpen(client);
        expect(client.getQueryData(boardQueries.detail(ticket.number).queryKey)).toBeNull();
        expect(screen.queryByText(warning)).toBeNull();
    });
});
