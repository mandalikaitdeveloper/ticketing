import { afterEach, expect, it, vi } from "vitest";
import { apiFetch, ApiClientError } from "@/lib/api";
import {
    categoryCounts, counters, priorityCounts, resolutionTime, statusCounts,
} from "@/features/ticket/summary/summary.service";

vi.mock("@/lib/api", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@/lib/api")>()),
    apiFetch: vi.fn(),
}));
afterEach(() => vi.resetAllMocks());

it("makes five GET calls with no query string and no body", async () => {
    await counters();
    await statusCounts();
    await priorityCounts();
    await categoryCounts();
    await resolutionTime();
    expect(vi.mocked(apiFetch).mock.calls).toEqual([
        ["/tickets/counters"],
        ["/tickets/dashboard/status-counts"],
        ["/tickets/dashboard/priority-counts"],
        ["/tickets/dashboard/category-counts"],
        ["/tickets/dashboard/resolution-time"],
    ]);
});

it("passes an ApiClientError of 403 to the caller", async () => {
    const error = new ApiClientError(403, "Akses ditolak");
    vi.mocked(apiFetch).mockRejectedValueOnce(error);
    await expect(statusCounts()).rejects.toBe(error);
});
