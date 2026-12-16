import { afterEach, describe, expect, it, vi } from "vitest";
import { apiFetch } from "@/lib/api";
import { list, rename } from "@/features/department/department.service";

vi.mock("@/lib/api", () => ({ apiFetch: vi.fn() }));
afterEach(() => vi.clearAllMocks());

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
});
