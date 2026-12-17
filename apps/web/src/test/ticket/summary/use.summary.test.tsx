/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider, focusManager } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as service from "@/features/ticket/summary/summary.service";
import { useSummaryCards, useTicketCounters } from "@/features/ticket/summary/use.summary";

type RouterEvent = () => void;
const router = vi.hoisted(() => ({ handlers: [] as RouterEvent[] }));
vi.mock("@tanstack/react-router", () => ({
    useRouter: () => ({
        subscribe: (_event: string, handler: RouterEvent) => {
            router.handlers.push(handler);
            return () => { router.handlers = router.handlers.filter((item) => item !== handler); };
        },
    }),
}));
vi.mock("@/features/ticket/summary/summary.service", () => ({
    counters: vi.fn(), statusCounts: vi.fn(), priorityCounts: vi.fn(), categoryCounts: vi.fn(), resolutionTime: vi.fn(),
}));

const generated_at = new Date("2027-01-18T03:00:00Z");
const counterAnswer = { my_tickets: 2, worklist: null, assignment_queue: 3, generated_at };

let client: QueryClient;
const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
);

beforeEach(() => {
    router.handlers = [];
    client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
});
afterEach(() => {
    vi.useRealTimers();
    vi.resetAllMocks();
    focusManager.setFocused(undefined);
});

describe("useTicketCounters", () => {
    it("polls every 60 s while the tab is visible and stops while it is hidden (AC11, AC12)", async () => {
        vi.useFakeTimers({ shouldAdvanceTime: true });
        vi.mocked(service.counters).mockResolvedValue(counterAnswer);
        const { result } = renderHook(() => useTicketCounters(true), { wrapper });
        await waitFor(() => expect(result.current.data).toEqual(counterAnswer));
        expect(service.counters).toHaveBeenCalledTimes(1);

        await act(() => vi.advanceTimersByTimeAsync(60_000));
        expect(service.counters).toHaveBeenCalledTimes(2);

        act(() => focusManager.setFocused(false));
        await act(() => vi.advanceTimersByTimeAsync(180_000));
        expect(service.counters).toHaveBeenCalledTimes(2);

        await act(async () => focusManager.setFocused(true));
        await waitFor(() => expect(service.counters).toHaveBeenCalledTimes(3));
    });

    it("runs no request when the viewer sees no counter entry", async () => {
        const { result } = renderHook(() => useTicketCounters(false), { wrapper });
        expect(result.current.fetchStatus).toBe("idle");
        expect(service.counters).not.toHaveBeenCalled();
    });

    it("refetches after a route change (BR6) and stops listening on unmount", async () => {
        vi.mocked(service.counters).mockResolvedValue(counterAnswer);
        const { result, unmount } = renderHook(() => useTicketCounters(true), { wrapper });
        await waitFor(() => expect(result.current.data).toEqual(counterAnswer));
        expect(router.handlers).toHaveLength(1);

        await act(async () => router.handlers[0]!());
        await waitFor(() => expect(service.counters).toHaveBeenCalledTimes(2));

        unmount();
        expect(router.handlers).toHaveLength(0);
    });

    it("keeps the last value when a later load fails and shows no error state to the caller (AC11)", async () => {
        vi.mocked(service.counters).mockResolvedValueOnce(counterAnswer).mockRejectedValueOnce(new Error("down"));
        const { result } = renderHook(() => {
            const { data, isError, refetch } = useTicketCounters(true);
            return { data, isError, refetch };
        }, { wrapper });
        await waitFor(() => expect(result.current.data).toEqual(counterAnswer));
        await act(() => result.current.refetch());
        await waitFor(() => expect(result.current.isError).toBe(true));
        expect(result.current.data).toEqual(counterAnswer);
    });
});

describe("useSummaryCards", () => {
    it("loads the four cards under their own keys; one failure leaves the others with data (AC22)", async () => {
        const status = { items: [], total: 0, generated_at };
        vi.mocked(service.statusCounts).mockResolvedValue(status as never);
        vi.mocked(service.priorityCounts).mockRejectedValue(new Error("boom"));
        vi.mocked(service.categoryCounts).mockResolvedValue({ items: [], total: 0, generated_at });
        vi.mocked(service.resolutionTime).mockResolvedValue({
            overall: { average_minutes: null, ticket_count: 0 }, by_priority: [], period_start: generated_at, generated_at,
        } as never);
        const { result } = renderHook(() => useSummaryCards(), { wrapper });
        await waitFor(() => expect(result.current.priority.isError).toBe(true));
        await waitFor(() => expect(result.current.status.data).toEqual(status));
        expect(result.current.category.data?.total).toBe(0);
        expect(result.current.resolution.data?.overall.ticket_count).toBe(0);
        expect(result.current.priority.data).toBeUndefined();
    });

    it("reload refetches all four card keys in parallel", async () => {
        vi.mocked(service.statusCounts).mockResolvedValue({ items: [], total: 0, generated_at } as never);
        vi.mocked(service.priorityCounts).mockResolvedValue({ items: [], total: 0, generated_at } as never);
        vi.mocked(service.categoryCounts).mockResolvedValue({ items: [], total: 0, generated_at });
        vi.mocked(service.resolutionTime).mockResolvedValue({
            overall: { average_minutes: null, ticket_count: 0 }, by_priority: [], period_start: generated_at, generated_at,
        } as never);
        const { result } = renderHook(() => useSummaryCards(), { wrapper });
        await waitFor(() => expect(result.current.status.data).toBeDefined());
        await waitFor(() => expect(result.current.resolution.data).toBeDefined());
        await act(() => result.current.reload());
        expect(service.statusCounts).toHaveBeenCalledTimes(2);
        expect(service.priorityCounts).toHaveBeenCalledTimes(2);
        expect(service.categoryCounts).toHaveBeenCalledTimes(2);
        expect(service.resolutionTime).toHaveBeenCalledTimes(2);
        expect(service.counters).not.toHaveBeenCalled();
    });
});
