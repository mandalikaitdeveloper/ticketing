import { afterEach, describe, expect, it, vi } from "vitest";
import type { Mock } from "vitest";

vi.mock("@/features/fg-grouping/fg-grouping.service", () => ({
    list: vi.fn(),
}));

import * as fgGroupingService from "@/features/fg-grouping/fg-grouping.service";
import {
    FG_GROUPING_PAGE_SIZE,
    FG_GROUPING_STALE_MS,
    fgGroupingKeys,
    fgGroupingQueries,
} from "@/features/fg-grouping/fg-grouping.queries";

const listMock = fgGroupingService.list as unknown as Mock;

const QUERY = { page: 1, take: 25 };

afterEach(() => listMock.mockReset());

describe("fgGroupingQueries.list", () => {
    it("uses the approved default page size of 25", () => {
        expect(FG_GROUPING_PAGE_SIZE).toBe(25);
    });

    it("keys the query by root, list, and the full query so a page or search never shares a cache entry", () => {
        const nextPage = { ...QUERY, page: 2 };
        const searched = { ...QUERY, search: "rose" };
        expect(fgGroupingQueries.list(QUERY).queryKey).toEqual(["fg-grouping", "list", QUERY]);
        expect(fgGroupingQueries.list(QUERY).queryKey).not.toEqual(fgGroupingQueries.list(nextPage).queryKey);
        expect(fgGroupingQueries.list(QUERY).queryKey).not.toEqual(fgGroupingQueries.list(searched).queryKey);
        expect(fgGroupingKeys.all).toEqual(["fg-grouping"]);
    });

    it("calls the service once with the query when the query function runs", async () => {
        listMock.mockResolvedValueOnce({ items: [], total: 0, page: 1, take: 25, query: QUERY });
        await (fgGroupingQueries.list(QUERY).queryFn as () => Promise<unknown>)();
        expect(listMock.mock.calls).toEqual([[QUERY]]);
    });

    it("never retries automatically and stays fresh for 30 s", () => {
        const options = fgGroupingQueries.list(QUERY);
        expect(options.retry).toBe(false);
        expect(FG_GROUPING_STALE_MS).toBe(30_000);
        expect(options.staleTime).toBe(FG_GROUPING_STALE_MS);
    });
});
