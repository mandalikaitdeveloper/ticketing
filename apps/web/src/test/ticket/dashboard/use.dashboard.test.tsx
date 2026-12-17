/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import * as service from "@/features/ticket/dashboard/dashboard.service";
import { useDashboardCards } from "@/features/ticket/dashboard/use.dashboard";

vi.mock("@/features/ticket/dashboard/dashboard.service", () => ({
    late: vi.fn(), workload: vi.fn(), firstResponse: vi.fn(),
}));
afterEach(() => vi.resetAllMocks());

const generated_at = new Date("2027-01-18T03:00:00Z");
const lateAnswer = { count: 0, items: [], generated_at };
const workloadAnswer = { items: [], generated_at };
const firstAnswer = { average_minutes: null, ticket_count: 0, period_start: generated_at, generated_at };

const make = () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    return renderHook(() => useDashboardCards(), { wrapper });
};

describe("useDashboardCards", () => {
    it("one failing query leaves the other two with data", async () => {
        vi.mocked(service.late).mockResolvedValue(lateAnswer);
        vi.mocked(service.workload).mockRejectedValue(new Error("boom"));
        vi.mocked(service.firstResponse).mockResolvedValue(firstAnswer);
        const { result } = make();
        await waitFor(() => expect(result.current.workload.isError).toBe(true));
        await waitFor(() => expect(result.current.late.data).toEqual(lateAnswer));
        expect(result.current.firstResponse.data).toEqual(firstAnswer);
    });

    it("reload refetches all three keys", async () => {
        vi.mocked(service.late).mockResolvedValue(lateAnswer);
        vi.mocked(service.workload).mockResolvedValue(workloadAnswer);
        vi.mocked(service.firstResponse).mockResolvedValue(firstAnswer);
        const { result } = make();
        await waitFor(() => expect(result.current.firstResponse.data).toBeDefined());
        await waitFor(() => expect(result.current.workload.data).toBeDefined());
        await act(() => result.current.reload());
        expect(service.late).toHaveBeenCalledTimes(2);
        expect(service.workload).toHaveBeenCalledTimes(2);
        expect(service.firstResponse).toHaveBeenCalledTimes(2);
    });
});
