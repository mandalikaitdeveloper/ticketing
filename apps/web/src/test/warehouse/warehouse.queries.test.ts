import { afterEach, describe, expect, it, vi } from "vitest";
import type { Mock } from "vitest";

vi.mock("@/features/warehouse/warehouse.service", () => ({
    list: vi.fn(),
    detail: vi.fn(),
}));

import * as warehouseService from "@/features/warehouse/warehouse.service";
import {
    WAREHOUSE_PAGE_SIZE,
    WAREHOUSE_STALE_MS,
    warehouseKeys,
    warehouseQueries,
} from "@/features/warehouse/warehouse.queries";

const listMock = warehouseService.list as unknown as Mock;
const detailMock = warehouseService.detail as unknown as Mock;

const QUERY = { page: 1, take: 25, sortBy: "updated_at" as const, sortOrder: "desc" as const };

afterEach(() => {
    listMock.mockReset();
    detailMock.mockReset();
});

describe("warehouseQueries.list", () => {
    it("uses the approved default page size of 25", () => {
        expect(WAREHOUSE_PAGE_SIZE).toBe(25);
    });

    it("keys the query by root, list, and the full query so a page or criterion never shares a cache entry", () => {
        const nextPage = { ...QUERY, page: 2 };
        const sorted = { ...QUERY, sortBy: "name" as const, sortOrder: "asc" as const };
        const typed = { ...QUERY, type: "RAW_MATERIAL" as const };
        expect(warehouseQueries.list(QUERY).queryKey).toEqual(["warehouse", "list", QUERY]);
        expect(warehouseQueries.list(QUERY).queryKey).not.toEqual(warehouseQueries.list(nextPage).queryKey);
        expect(warehouseQueries.list(QUERY).queryKey).not.toEqual(warehouseQueries.list(sorted).queryKey);
        expect(warehouseQueries.list(QUERY).queryKey).not.toEqual(warehouseQueries.list(typed).queryKey);
        expect(warehouseKeys.all).toEqual(["warehouse"]);
    });

    it("calls the service once with the query when the query function runs", async () => {
        listMock.mockResolvedValueOnce({ items: [], total: 0, page: 1, take: 25, query: QUERY });
        await (warehouseQueries.list(QUERY).queryFn as () => Promise<unknown>)();
        expect(listMock.mock.calls).toEqual([[QUERY]]);
    });

    it("never retries automatically and stays fresh for 30 s", () => {
        const options = warehouseQueries.list(QUERY);
        expect(options.retry).toBe(false);
        expect(WAREHOUSE_STALE_MS).toBe(30_000);
        expect(options.staleTime).toBe(WAREHOUSE_STALE_MS);
    });
});

describe("warehouseQueries.detail", () => {
    it("keys the query by root, detail, and the slug, apart from every list key", () => {
        const key = warehouseQueries.detail("gudang-jakarta").queryKey;
        expect(key).toEqual(["warehouse", "detail", "gudang-jakarta"]);
        expect(key).not.toEqual(warehouseQueries.detail("gudang-bandung").queryKey);
        expect(key).not.toEqual(warehouseQueries.list(QUERY).queryKey);
        expect(warehouseKeys.detail("gudang-jakarta")).toEqual(key);
    });

    it("calls the detail service once with the slug", async () => {
        detailMock.mockResolvedValueOnce({ slug: "gudang-jakarta" });
        await (warehouseQueries.detail("gudang-jakarta").queryFn as () => Promise<unknown>)();
        expect(detailMock.mock.calls).toEqual([["gudang-jakarta"]]);
        expect(listMock).not.toHaveBeenCalled();
    });

    it("never retries automatically and stays fresh for 30 s", () => {
        const options = warehouseQueries.detail("gudang-jakarta");
        expect(options.retry).toBe(false);
        expect(options.staleTime).toBe(WAREHOUSE_STALE_MS);
    });
});
