/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import { Provider, createStore } from "jotai";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiClientError } from "@/lib/api";
import { notificationAtom, errorAtom } from "@/shared/store";
import { IT_CALENDAR_KEY } from "@/features/it-calendar/it-calendar.queries";
import { SUMMARY_KEY } from "@/features/ticket/summary/summary.queries";
import { TICKET_KEY, ticketQueries } from "@/features/ticket/ticket.queries";
import * as service from "@/features/ticket/work/work.service";
import {
    useActionTicketClose, useActionTicketCloseNoResponse, useActionTicketStart, useFormTicketRequestInfo,
    useFormTicketReopen, useFormTicketResolve,
} from "@/features/ticket/work/use.work";
import { makeTicket } from "../ticket.fixture";

vi.mock("@/features/ticket/work/work.service", () => ({
    start: vi.fn(), close: vi.fn(), closeWithoutResponse: vi.fn(), requestInfo: vi.fn(), resolve: vi.fn(), reopen: vi.fn(),
}));
afterEach(() => vi.resetAllMocks());

function setup() {
    const client = new QueryClient();
    const store = createStore();
    const wrapper = ({ children }: { children: ReactNode }) => (
        <Provider store={store}><QueryClientProvider client={client}>{children}</QueryClientProvider></Provider>
    );
    return { client, store, wrapper, invalidate: vi.spyOn(client, "invalidateQueries") };
}
const key = "7fe500f9-e9fa-4e1a-8fa7-985bb6428df1";

describe("work mutations", () => {
    it("calls the service with the ticket number, shows the success toast, and refreshes every ticket view", async () => {
        const { client, store, wrapper, invalidate } = setup();
        const started = makeTicket({ status: "in_progress", version: 2 });
        vi.mocked(service.start).mockResolvedValueOnce(started);
        vi.mocked(service.close).mockResolvedValueOnce({ ...started, status: "closed", version: 3 });
        vi.mocked(service.closeWithoutResponse).mockResolvedValueOnce({ ...started, status: "closed", version: 4 });
        vi.mocked(service.requestInfo).mockResolvedValueOnce({ ...started, status: "waiting_requester", version: 5, replayed: false });
        vi.mocked(service.resolve).mockResolvedValueOnce({ ...started, status: "resolved", version: 6, replayed: false });
        vi.mocked(service.reopen).mockResolvedValueOnce({ ...started, version: 7, replayed: false });
        const { result } = renderHook(() => ({
            start: useActionTicketStart(1087), close: useActionTicketClose(1087), closeNo: useActionTicketCloseNoResponse(1087),
            info: useFormTicketRequestInfo(1087), resolve: useFormTicketResolve(1087), reopen: useFormTicketReopen(1087),
        }), { wrapper });

        await act(() => result.current.start.mutateAsync({ version: 1 }));
        expect(store.get(notificationAtom)?.message).toBe("Tiket TKT-1087 mulai diproses");
        await act(() => result.current.close.mutateAsync({ version: 2 }));
        expect(store.get(notificationAtom)?.message).toBe("Tiket TKT-1087 ditutup");
        await act(() => result.current.closeNo.mutateAsync({ reason: "Tidak menjawab", version: 3 }));
        await act(() => result.current.info.mutateAsync({ body: { body: "Versi?", version: 4, idempotency_key: key }, files: [] }));
        expect(store.get(notificationAtom)?.message).toBe("Pertanyaan terkirim");
        await act(() => result.current.resolve.mutateAsync({ body: { body: "Selesai", version: 5, idempotency_key: key }, files: [] }));
        expect(store.get(notificationAtom)?.message).toBe("Tiket TKT-1087 ditandai selesai");
        await act(() => result.current.reopen.mutateAsync({ body: { body: "Masih", version: 6, idempotency_key: key }, files: [] }));
        expect(store.get(notificationAtom)?.message).toBe("Tiket TKT-1087 kembali diproses");

        expect(service.start).toHaveBeenCalledExactlyOnceWith(1087, { version: 1 });
        expect(service.close).toHaveBeenCalledExactlyOnceWith(1087, { version: 2 });
        expect(service.closeWithoutResponse).toHaveBeenCalledExactlyOnceWith(1087, { reason: "Tidak menjawab", version: 3 });
        expect(service.requestInfo).toHaveBeenCalledExactlyOnceWith(1087, { body: "Versi?", version: 4, idempotency_key: key }, []);
        // Each own work action also refreshes the sidebar badges (F5b): a reopen moves a ticket between the counters.
        expect(invalidate.mock.calls).toEqual(Array.from({ length: 6 }, () => [
            [{ queryKey: [TICKET_KEY], type: "all" }],
            [{ queryKey: [SUMMARY_KEY, "counters"] }],
            [{ queryKey: [IT_CALENDAR_KEY, "entries"], type: "all" }],
        ]).flat());
        expect(client.getQueryData(ticketQueries.detail(1087).queryKey)).toMatchObject({ version: 7 });
    });

    it("invalidates the calendar entries after a work action moves a bar (AC85)", async () => {
        const { client, wrapper } = setup();
        const entriesKey = [IT_CALENDAR_KEY, "entries", { from: "2027-01-01" }];
        client.setQueryData(entriesKey, { entries: [] });
        vi.mocked(service.start).mockResolvedValueOnce(makeTicket({ status: "in_progress", version: 2 }));
        const { result } = renderHook(() => useActionTicketStart(1087), { wrapper });
        await act(() => result.current.mutateAsync({ version: 1 }));
        expect(client.getQueryState(entriesKey)?.isInvalidated).toBe(true);
    });

    it("shows the reload toast and reloads on a 409, and reloads quietly on a 404 (409 and 404 recovery)", async () => {
        const { store, wrapper, invalidate } = setup();
        const { result } = renderHook(() => useActionTicketStart(1087), { wrapper });
        vi.mocked(service.start).mockRejectedValueOnce(new ApiClientError(409, "Conflict", { code: "STALE_VERSION" }));
        await act(() => result.current.mutateAsync({ version: 1 }).catch(() => undefined));
        expect(store.get(errorAtom)?.message).toBe("Tiket sudah berubah. Data dimuat ulang.");
        expect(invalidate).toHaveBeenCalledWith({ queryKey: [TICKET_KEY], type: "all" });

        invalidate.mockClear();
        store.set(errorAtom, { message: "" });
        vi.mocked(service.start).mockRejectedValueOnce(new ApiClientError(404, "Not found", {}));
        await act(() => result.current.mutateAsync({ version: 1 }).catch(() => undefined));
        expect(store.get(errorAtom).message).toBe("");
        expect(invalidate).toHaveBeenCalledWith({ queryKey: [TICKET_KEY], type: "all" });
    });

    it("leaves the grace-period 409 text to the dialog but still reloads the stale flag (AC51, AC55)", async () => {
        const { store, wrapper, invalidate } = setup();
        const { result } = renderHook(() => useActionTicketClose(1087), { wrapper });
        vi.mocked(service.close).mockRejectedValueOnce(new ApiClientError(409, "Conflict", { code: "GRACE_PERIOD_ACTIVE" }));
        await act(() => result.current.mutateAsync({ version: 1 }).catch(() => undefined));
        expect(store.get(errorAtom).message).toBe("");
        expect(invalidate).toHaveBeenCalledExactlyOnceWith({ queryKey: [TICKET_KEY], type: "all" });
    });

    it("keeps the idempotency conflict for the form: no generic toast, no reload", async () => {
        const { store, wrapper, invalidate } = setup();
        const { result } = renderHook(() => useFormTicketResolve(1087), { wrapper });
        vi.mocked(service.resolve).mockRejectedValueOnce(new ApiClientError(409, "Conflict", { code: "IDEMPOTENCY_CONFLICT" }));
        await act(() => result.current.mutateAsync({ body: { body: "x", version: 1, idempotency_key: key }, files: [] }).catch(() => undefined));
        expect(store.get(errorAtom).message).toBe("");
        expect(invalidate).not.toHaveBeenCalled();
    });
});
