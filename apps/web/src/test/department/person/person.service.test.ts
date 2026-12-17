import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiClientError, apiFetch } from "@/lib/api";
import { list } from "@/features/department/person/person.service";

vi.mock("@/lib/api", async (importOriginal) => ({
    ...await importOriginal<typeof import("@/lib/api")>(),
    apiFetch: vi.fn(),
}));
afterEach(() => vi.resetAllMocks());

describe("person service", () => {
    it("sends the it_staff and take filters as search params to /persons", async () => {
        const response = { items: [], total: 0, page: 1, take: 100 };
        vi.mocked(apiFetch).mockResolvedValueOnce(response);

        const data = await list({ it_staff: true, take: 100 });

        expect(data).toBe(response);
        expect(vi.mocked(apiFetch).mock.calls).toEqual([["/persons", { searchParams: { it_staff: true, take: 100 } }]]);
    });

    it.each([403, 422])("passes the same ApiClientError %s", async (status) => {
        const error = new ApiClientError(status, "Failed");
        vi.mocked(apiFetch).mockRejectedValueOnce(error);

        await expect(list({ it_staff: true, take: 100 })).rejects.toBe(error);
    });
});
