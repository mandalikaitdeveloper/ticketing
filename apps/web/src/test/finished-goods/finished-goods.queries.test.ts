import { afterEach, describe, expect, it, vi } from "vitest";
import type { Mock } from "vitest";

vi.mock("@/features/finished-goods/finished-goods.service", () => ({
    list: vi.fn(),
    filterOptions: vi.fn(),
}));

import * as finishedGoodsService from "@/features/finished-goods/finished-goods.service";
import {
    FINISHED_GOODS_OPTIONS_STALE_MS,
    FINISHED_GOODS_PAGE_SIZE,
    FINISHED_GOODS_STALE_MS,
    finishedGoodsKeys,
    finishedGoodsQueries,
} from "@/features/finished-goods/finished-goods.queries";

const listMock = finishedGoodsService.list as unknown as Mock;
const optionsMock = finishedGoodsService.filterOptions as unknown as Mock;

afterEach(() => {
    listMock.mockReset();
    optionsMock.mockReset();
});

describe("finishedGoodsQueries.list", () => {
    it("uses the approved default page size of 25", () => {
        expect(FINISHED_GOODS_PAGE_SIZE).toBe(25);
    });

    it("keys the query by root, list, and the full query so a page or filter never shares a cache entry", () => {
        const first = { page: 1, take: 25, search: "FG" };
        const nextPage = { page: 2, take: 25, search: "FG" };
        const filtered = { page: 1, take: 25, search: "FG", status: "DISCONTINUE" as const };
        expect(finishedGoodsQueries.list(first).queryKey).toEqual(["finished-goods", "list", first]);
        expect(finishedGoodsQueries.list(first).queryKey).not.toEqual(finishedGoodsQueries.list(nextPage).queryKey);
        expect(finishedGoodsQueries.list(first).queryKey).not.toEqual(finishedGoodsQueries.list(filtered).queryKey);
        expect(finishedGoodsKeys.all).toEqual(["finished-goods"]);
    });

    it("calls the service once with the query when the query function runs", async () => {
        listMock.mockResolvedValueOnce({ items: [], total: 0, page: 1, take: 25, query: { page: 1, take: 25 } });
        const options = finishedGoodsQueries.list({ page: 1, take: 25, search: "FG" });
        await (options.queryFn as () => Promise<unknown>)();
        expect(listMock.mock.calls).toEqual([[{ page: 1, take: 25, search: "FG" }]]);
    });

    it("never retries automatically and stays fresh for 30 s", () => {
        const options = finishedGoodsQueries.list({ page: 1, take: 25 });
        expect(options.retry).toBe(false);
        expect(FINISHED_GOODS_STALE_MS).toBe(30_000);
        expect(options.staleTime).toBe(FINISHED_GOODS_STALE_MS);
    });
});

describe("finishedGoodsQueries.filterOptions", () => {
    it("has its own key, separate from every list key", () => {
        const key = finishedGoodsQueries.filterOptions().queryKey;
        expect(key).toEqual(["finished-goods", "filter-options"]);
        expect(key).not.toEqual(finishedGoodsQueries.list({ page: 1, take: 25 }).queryKey);
        expect(finishedGoodsKeys.filterOptions()).toEqual(key);
    });

    it("calls the options service once, without the list query", async () => {
        optionsMock.mockResolvedValueOnce({ categories: [], sizes: [] });
        await (finishedGoodsQueries.filterOptions().queryFn as () => Promise<unknown>)();
        expect(optionsMock.mock.calls).toEqual([[]]);
        expect(listMock).not.toHaveBeenCalled();
    });

    it("never retries automatically and keeps master data fresh for 5 minutes", () => {
        const options = finishedGoodsQueries.filterOptions();
        expect(options.retry).toBe(false);
        expect(FINISHED_GOODS_OPTIONS_STALE_MS).toBe(300_000);
        expect(options.staleTime).toBe(FINISHED_GOODS_OPTIONS_STALE_MS);
    });
});
