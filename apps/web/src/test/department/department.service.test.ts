import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiClientError, apiFetch } from "@/lib/api";
import { list, rename } from "@/features/department/department.service";

vi.mock("@/lib/api", async (importOriginal) => ({
    ...await importOriginal<typeof import("@/lib/api")>(),
    apiFetch: vi.fn(),
}));
afterEach(() => vi.resetAllMocks());

describe("department service", () => {
    it("sends the list query and only the display name for a rename", async () => {
        const query = { page: 2, take: 20, search: "gudang" };
        const body = { display_name: "Gudang" };

        await list(query);
        await rename("gudang/barat", body);

        expect(vi.mocked(apiFetch).mock.calls).toEqual([
            ["/departments", { searchParams: query }],
            ["/departments/gudang%2Fbarat", { method: "PATCH", json: body }],
        ]);
    });

    it.each([422, 404])("passes the same ApiClientError %s from the list and the rename", async (status) => {
        const listError = new ApiClientError(status, "list failed", { code: "X" });
        const renameError = new ApiClientError(status, "rename failed", { code: "Y" });
        vi.mocked(apiFetch).mockRejectedValueOnce(listError).mockRejectedValueOnce(renameError);

        await expect(list({ page: 1, take: 20 })).rejects.toBe(listError);
        await expect(rename("gudang", { display_name: "Gudang" })).rejects.toBe(renameError);
        expect(listError).toMatchObject({ status, body: { code: "X" } });
    });
});
