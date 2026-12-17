import { afterEach, expect, it, vi } from "vitest";
import { apiFetch, ApiClientError } from "@/lib/api";
import { firstResponse, late, workload } from "@/features/ticket/dashboard/dashboard.service";

vi.mock("@/lib/api", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@/lib/api")>()),
    apiFetch: vi.fn(),
}));
afterEach(() => vi.resetAllMocks());

it("makes three GET calls with no query string and no body", async () => {
    await late();
    await workload();
    await firstResponse();
    expect(vi.mocked(apiFetch).mock.calls).toEqual([
        ["/tickets/dashboard/late"],
        ["/tickets/dashboard/workload"],
        ["/tickets/dashboard/first-response"],
    ]);
});

it("passes an ApiClientError of 403 to the caller", async () => {
    const error = new ApiClientError(403, "Akses ditolak");
    vi.mocked(apiFetch).mockRejectedValueOnce(error);
    await expect(late()).rejects.toBe(error);
});
