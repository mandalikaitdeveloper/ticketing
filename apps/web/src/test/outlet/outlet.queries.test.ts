import { afterEach, describe, expect, it, vi } from "vitest";
import type { Mock } from "vitest";

vi.mock("@/features/outlet/outlet.service", () => ({
    list: vi.fn(),
    detail: vi.fn(),
}));

import * as outletService from "@/features/outlet/outlet.service";
import { OUTLET_PAGE_SIZE, OUTLET_STALE_MS, outletKeys, outletQueries } from "@/features/outlet/outlet.queries";

const listMock = outletService.list as unknown as Mock;
const detailMock = outletService.detail as unknown as Mock;

const QUERY = { page: 1, take: 25, sortBy: "updated_at" as const, sortOrder: "desc" as const };

afterEach(() => {
    listMock.mockReset();
    detailMock.mockReset();
});

describe("outletQueries.list", () => {
    it("uses the approved default page size of 25", () => {
        expect(OUTLET_PAGE_SIZE).toBe(25);
    });

    it("keys the query by root, list, and the full query so a page or criterion never shares a cache entry", () => {
        const nextPage = { ...QUERY, page: 2 };
        const sorted = { ...QUERY, sortBy: "code" as const, sortOrder: "asc" as const };
        const typed = { ...QUERY, type: "POPUP" as const };
        expect(outletQueries.list(QUERY).queryKey).toEqual(["outlet", "list", QUERY]);
        expect(outletQueries.list(QUERY).queryKey).not.toEqual(outletQueries.list(nextPage).queryKey);
        expect(outletQueries.list(QUERY).queryKey).not.toEqual(outletQueries.list(sorted).queryKey);
        expect(outletQueries.list(QUERY).queryKey).not.toEqual(outletQueries.list(typed).queryKey);
        expect(outletKeys.all).toEqual(["outlet"]);
    });

    it("calls the service once with the query when the query function runs", async () => {
        listMock.mockResolvedValueOnce({ items: [], total: 0, page: 1, take: 25, query: QUERY });
        await (outletQueries.list(QUERY).queryFn as () => Promise<unknown>)();
        expect(listMock.mock.calls).toEqual([[QUERY]]);
    });

    it("never retries automatically and stays fresh for 30 s", () => {
        const options = outletQueries.list(QUERY);
        expect(options.retry).toBe(false);
        expect(OUTLET_STALE_MS).toBe(30_000);
        expect(options.staleTime).toBe(OUTLET_STALE_MS);
    });
});

describe("outletQueries.detail", () => {
    it("keys the query by root, detail, and the code, apart from every list key", () => {
        const key = outletQueries.detail("OUT-001").queryKey;
        expect(key).toEqual(["outlet", "detail", "OUT-001"]);
        expect(key).not.toEqual(outletQueries.detail("OUT-002").queryKey);
        expect(key).not.toEqual(outletQueries.list(QUERY).queryKey);
        expect(outletKeys.detail("OUT-001")).toEqual(key);
    });

    it("calls the detail service once with the code", async () => {
        detailMock.mockResolvedValueOnce({ code: "OUT-001" });
        await (outletQueries.detail("OUT-001").queryFn as () => Promise<unknown>)();
        expect(detailMock.mock.calls).toEqual([["OUT-001"]]);
        expect(listMock).not.toHaveBeenCalled();
    });

    it("never retries automatically and stays fresh for 30 s", () => {
        const options = outletQueries.detail("OUT-001");
        expect(options.retry).toBe(false);
        expect(options.staleTime).toBe(OUTLET_STALE_MS);
    });
});
