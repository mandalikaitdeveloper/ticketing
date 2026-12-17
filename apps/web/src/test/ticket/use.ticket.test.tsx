/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import { Provider, createStore } from "jotai";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ResponseTicketDTO } from "@ticketing/shared/ticket/ticket.schema";
import { SUMMARY_KEY } from "@/features/ticket/summary/summary.queries";
import { TICKET_KEY, ticketQueries } from "@/features/ticket/ticket.queries";
import * as service from "@/features/ticket/ticket.service";
import { useActionTicketCancel, useFormTicketCreate, useFormTicketEdit } from "@/features/ticket/use.ticket";
import { useTicketUploadKey } from "@/features/ticket/reply/use.reply";
import { makeTicket } from "./ticket.fixture";

vi.mock("@/features/ticket/ticket.service", () => ({ create: vi.fn(), edit: vi.fn(), cancel: vi.fn() }));
afterEach(() => vi.resetAllMocks());

const queryTicket = makeTicket({ number: 12, title: "VPN", description: "Terputus" });
const body = { title: queryTicket.title, description: queryTicket.description, type: queryTicket.type, category_id: queryTicket.category.id };

describe("ticket mutations and creation key", () => {
    it("keeps the key across renders and rotates it after an acknowledged outcome", () => {
        const { result, rerender } = renderHook(useTicketUploadKey);
        const first = result.current.keyFor("request", []);
        expect(first).toMatch(/^[0-9a-f-]{36}$/i);
        rerender();
        expect(result.current.keyFor("request", [])).toBe(first);
        expect(result.current.keyFor("changed", [])).not.toBe(first);
        const file = new File(["x"], "catatan.txt");
        const withFile = result.current.keyFor("changed", [file]);
        expect(result.current.keyFor("changed", [file])).toBe(withFile);
        result.current.forgetKey();
        expect(result.current.keyFor("changed", [file])).not.toBe(withFile);
    });

    it("refreshes all ticket views after create, edit, and cancel", async () => {
        const client = new QueryClient();
        const store = createStore();
        const wrapper = ({ children }: { children: ReactNode }) => (
            <Provider store={store}><QueryClientProvider client={client}>{children}</QueryClientProvider></Provider>
        );
        const invalidate = vi.spyOn(client, "invalidateQueries");
        const created = { ...queryTicket, replayed: true };
        const edited = { ...queryTicket, title: "VPN gudang", version: 2 };
        const cancelled: ResponseTicketDTO = { ...edited, status: "cancelled", allowed_actions: [], version: 3 };
        vi.mocked(service.create).mockResolvedValueOnce(created);
        vi.mocked(service.edit).mockResolvedValueOnce(edited);
        vi.mocked(service.cancel).mockResolvedValueOnce(cancelled);

        const { result } = renderHook(() => ({
            create: useFormTicketCreate(), edit: useFormTicketEdit(12), cancel: useActionTicketCancel(12),
        }), { wrapper });
        await act(() => result.current.create.mutateAsync({ body: { ...body, idempotency_key: crypto.randomUUID() }, files: [] }));
        await act(() => result.current.edit.mutateAsync({ ...body, title: "VPN gudang", version: 1 }));
        await act(() => result.current.cancel.mutateAsync({ version: 2 }));

        expect(service.edit).toHaveBeenCalledExactlyOnceWith(12, { ...body, title: "VPN gudang", version: 1 });
        expect(service.cancel).toHaveBeenCalledExactlyOnceWith(12, { version: 2 });
        // Each own mutation also refreshes the sidebar counters, so no badge waits for the 60 s poll (F5b).
        expect(invalidate.mock.calls).toEqual(Array.from({ length: 3 }, () => [
            [{ queryKey: [TICKET_KEY], type: "all" }],
            [{ queryKey: [SUMMARY_KEY, "counters"] }],
        ]).flat());
        expect(client.getQueryData(ticketQueries.detail(12).queryKey)).toEqual(cancelled);
    });
});
