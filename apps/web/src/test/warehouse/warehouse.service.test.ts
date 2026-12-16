import { afterEach, describe, expect, it, vi } from "vitest";
import type { Mock } from "vitest";

vi.mock("@/lib/api", () => ({
    apiFetch: vi.fn(),
}));

import { apiFetch } from "@/lib/api";
import * as warehouseService from "@/features/warehouse/warehouse.service";

const apiFetchMock = apiFetch as unknown as Mock;

const PAGE = { items: [], total: 0, page: 1, take: 25, query: { page: 1, take: 25, sortBy: "updated_at", sortOrder: "desc" } };

afterEach(() => apiFetchMock.mockReset());

describe("warehouseService.list", () => {
    it("GETs /warehouses with page, take, and the sort pair when no criterion is set", async () => {
        apiFetchMock.mockResolvedValueOnce(PAGE as never);
        await warehouseService.list({ page: 1, take: 25, sortBy: "updated_at", sortOrder: "desc" });
        expect(apiFetchMock.mock.calls).toEqual([
            ["/warehouses", { searchParams: { page: 1, take: 25, sortBy: "updated_at", sortOrder: "desc" } }],
        ]);
    });

    it("forwards search, type, and sort in one request", async () => {
        apiFetchMock.mockResolvedValueOnce(PAGE as never);
        await warehouseService.list({
            page: 3,
            take: 50,
            search: "jakarta",
            type: "RAW_MATERIAL",
            sortBy: "name",
            sortOrder: "asc",
        });
        expect(apiFetchMock.mock.calls).toEqual([
            [
                "/warehouses",
                {
                    searchParams: {
                        page: 3,
                        take: 50,
                        search: "jakarta",
                        type: "RAW_MATERIAL",
                        sortBy: "name",
                        sortOrder: "asc",
                    },
                },
            ],
        ]);
    });

    it("omits absent search and type instead of sending empty values", async () => {
        apiFetchMock.mockResolvedValueOnce(PAGE as never);
        await warehouseService.list({
            page: 1,
            take: 10,
            search: undefined,
            type: undefined,
            sortBy: "created_at",
            sortOrder: "asc",
        });
        expect(apiFetchMock.mock.calls).toEqual([
            ["/warehouses", { searchParams: { page: 1, take: 10, sortBy: "created_at", sortOrder: "asc" } }],
        ]);
    });

    it("returns the page the API sends", async () => {
        const page = { ...PAGE, total: 63 };
        apiFetchMock.mockResolvedValueOnce(page as never);
        await expect(
            warehouseService.list({ page: 1, take: 25, sortBy: "updated_at", sortOrder: "desc" }),
        ).resolves.toEqual(page);
    });

    it("lets an API error surface without catching it", async () => {
        const failure = new Error("boom");
        apiFetchMock.mockRejectedValueOnce(failure);
        await expect(
            warehouseService.list({ page: 1, take: 25, sortBy: "updated_at", sortOrder: "desc" }),
        ).rejects.toBe(failure);
        expect(apiFetchMock).toHaveBeenCalledTimes(1);
    });
});

describe("warehouseService.detail", () => {
    it("GETs /warehouses/:slug without a query", async () => {
        const detail = { slug: "gudang-jakarta", name: "Gudang Jakarta" };
        apiFetchMock.mockResolvedValueOnce(detail as never);
        await expect(warehouseService.detail("gudang-jakarta")).resolves.toEqual(detail);
        expect(apiFetchMock.mock.calls).toEqual([["/warehouses/gudang-jakarta"]]);
    });

    it("encodes the slug as one path segment", async () => {
        apiFetchMock.mockResolvedValueOnce({} as never);
        await warehouseService.detail("../finished-goods?x=1#y");
        expect(apiFetchMock.mock.calls).toEqual([["/warehouses/..%2Ffinished-goods%3Fx%3D1%23y"]]);
    });

    it("lets an API error surface without catching it", async () => {
        const failure = new Error("down");
        apiFetchMock.mockRejectedValueOnce(failure);
        await expect(warehouseService.detail("gudang-jakarta")).rejects.toBe(failure);
        expect(apiFetchMock).toHaveBeenCalledTimes(1);
    });
});
