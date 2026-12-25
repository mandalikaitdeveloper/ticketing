import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiClientError, apiFetch } from "@/lib/api";
import * as board from "@/features/ticket/board/board.service";
import { ids, makeBoard } from "./board.fixture";

vi.mock("@/lib/api", async (importOriginal) => ({
    ...await importOriginal<typeof import("@/lib/api")>(),
    apiFetch: vi.fn(),
}));
afterEach(() => vi.resetAllMocks());

describe("board API client", () => {
    it("reads the board of one ticket", async () => {
        await board.get(42);
        expect(vi.mocked(apiFetch).mock.calls).toEqual([["/tickets/42/board"]]);
    });

    it("sends the empty strict body for create and done mark", async () => {
        await board.create(42);
        await board.markDone(42, ids.doing);
        expect(vi.mocked(apiFetch).mock.calls).toEqual([
            ["/tickets/42/board", { method: "POST", json: {} }],
            [`/tickets/42/board/columns/${ids.doing}/done`, { method: "POST", json: {} }],
        ]);
    });

    it("calls the four column endpoints with their method and body", async () => {
        await board.addColumn(42, { name: "Uji coba" });
        await board.renameColumn(42, ids.todo, { name: "Rencana" });
        await board.moveColumn(42, ids.todo, { position: 2 });
        await board.deleteColumn(42, ids.todo);
        expect(vi.mocked(apiFetch).mock.calls).toEqual([
            ["/tickets/42/board/columns", { method: "POST", json: { name: "Uji coba" } }],
            [`/tickets/42/board/columns/${ids.todo}`, { method: "PATCH", json: { name: "Rencana" } }],
            [`/tickets/42/board/columns/${ids.todo}/move`, { method: "POST", json: { position: 2 } }],
            [`/tickets/42/board/columns/${ids.todo}`, { method: "DELETE" }],
        ]);
    });

    it("calls the four card endpoints with their method and body", async () => {
        await board.addCard(42, { column_id: ids.todo, title: "Siapkan server" });
        await board.updateCard(42, ids.a, { target_date: null, assignee_id: null });
        await board.moveCard(42, ids.a, { column_id: ids.doing, position: 0 });
        await board.deleteCard(42, ids.a);
        expect(vi.mocked(apiFetch).mock.calls).toEqual([
            ["/tickets/42/board/cards", { method: "POST", json: { column_id: ids.todo, title: "Siapkan server" } }],
            [`/tickets/42/board/cards/${ids.a}`, { method: "PATCH", json: { target_date: null, assignee_id: null } }],
            [`/tickets/42/board/cards/${ids.a}/move`, { method: "POST", json: { column_id: ids.doing, position: 0 } }],
            [`/tickets/42/board/cards/${ids.a}`, { method: "DELETE" }],
        ]);
    });

    it("hands the answer of the API to the caller, for a read and a write (D-F3)", async () => {
        const answer = makeBoard();
        vi.mocked(apiFetch).mockResolvedValue(answer);
        await expect(board.get(42)).resolves.toBe(answer);
        await expect(board.moveCard(42, ids.a, { column_id: ids.doing, position: 0 })).resolves.toBe(answer);
    });

    it("hands the refusal of the API to the caller (D-F3)", async () => {
        const refusal = new ApiClientError(409, "Papan hanya bisa dibaca", { code: "BOARD_READ_ONLY" });
        vi.mocked(apiFetch).mockRejectedValue(refusal);
        await expect(board.get(42)).rejects.toBe(refusal);
        await expect(board.create(42)).rejects.toBe(refusal);
    });
});
