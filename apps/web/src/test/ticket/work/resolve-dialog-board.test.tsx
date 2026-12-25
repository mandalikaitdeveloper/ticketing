/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Provider } from "jotai";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ResponseTicketBoardDTO } from "@ticketing/shared/ticket/board/board.schema";
import { boardQueries } from "@/features/ticket/board/board.queries";
import * as boards from "@/features/ticket/board/board.service";
import { ResolveDialog } from "@/features/ticket/work/components/resolve-dialog";
import * as work from "@/features/ticket/work/work.service";
import { ApiClientError } from "@/lib/api";
import { PERMISSIONS } from "@/shared/permissions";
import { makeBoard } from "../board/board.fixture";
import { assignmentStore, makeTicket, stubFormObservers } from "../ticket.fixture";

vi.mock("@/features/ticket/work/work.service", () => ({ resolve: vi.fn() }));
vi.mock("@/features/ticket/board/board.service", () => ({ get: vi.fn() }));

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
        client.setQueryData(boardQueries.detail(ticket.number).queryKey, makeBoard(), { updatedAt: Date.now() - 60_000 });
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
});
