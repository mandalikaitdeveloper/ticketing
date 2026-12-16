import { afterEach, describe, expect, it, vi } from "vitest";
import type { Mock } from "vitest";

vi.mock("@/lib/api", () => ({
    apiFetch: vi.fn(),
}));

import { apiFetch } from "@/lib/api";
import * as finishedGoodsService from "@/features/finished-goods/finished-goods.service";

const apiFetchMock = apiFetch as unknown as Mock;

const PAGE = { items: [], total: 0, page: 1, take: 25, query: { page: 1, take: 25 } };

afterEach(() => apiFetchMock.mockReset());

describe("finishedGoodsService.list", () => {
    it("GETs /finished-goods with page and take only when no criterion is set", async () => {
        apiFetchMock.mockResolvedValueOnce(PAGE as never);
        await finishedGoodsService.list({ page: 1, take: 25 });
        expect(apiFetchMock.mock.calls).toEqual([["/finished-goods", { searchParams: { page: 1, take: 25 } }]]);
    });

    it("forwards search and all four filters in one request", async () => {
        apiFetchMock.mockResolvedValueOnce(PAGE as never);
        await finishedGoodsService.list({
            page: 3,
            take: 50,
            search: "FG-001",
            category_slug: "eau-de-parfum",
            size: 100,
            status: "DISCONTINUE",
            gender: "WOMEN",
        });
        expect(apiFetchMock.mock.calls).toEqual([
            [
                "/finished-goods",
                {
                    searchParams: {
                        page: 3,
                        take: 50,
                        search: "FG-001",
                        category_slug: "eau-de-parfum",
                        size: 100,
                        status: "DISCONTINUE",
                        gender: "WOMEN",
                    },
                },
            ],
        ]);
    });

    it("omits absent criteria instead of sending empty values", async () => {
        apiFetchMock.mockResolvedValueOnce(PAGE as never);
        await finishedGoodsService.list({
            page: 1,
            take: 10,
            search: undefined,
            category_slug: undefined,
            size: undefined,
            status: undefined,
            gender: undefined,
        });
        expect(apiFetchMock.mock.calls).toEqual([["/finished-goods", { searchParams: { page: 1, take: 10 } }]]);
    });

    it("never sends a cursor upstream, even when a caller passes one", async () => {
        apiFetchMock.mockResolvedValueOnce(PAGE as never);
        const withCursor = { page: 1, take: 25, cursor: "YWJj" } as unknown as Parameters<
            typeof finishedGoodsService.list
        >[0];
        await finishedGoodsService.list(withCursor);
        const [, init] = apiFetchMock.mock.calls[0] as [string, { searchParams: Record<string, unknown> }];
        expect(init.searchParams).not.toHaveProperty("cursor");
    });

    it("returns the page the API sends", async () => {
        const page = { ...PAGE, total: 63 };
        apiFetchMock.mockResolvedValueOnce(page as never);
        await expect(finishedGoodsService.list({ page: 1, take: 25 })).resolves.toEqual(page);
    });

    it("lets an API error surface without catching it", async () => {
        const failure = new Error("boom");
        apiFetchMock.mockRejectedValueOnce(failure);
        await expect(finishedGoodsService.list({ page: 1, take: 25 })).rejects.toBe(failure);
        expect(apiFetchMock).toHaveBeenCalledTimes(1);
    });
});

describe("finishedGoodsService.filterOptions", () => {
    it("GETs /finished-goods/filter-options without a query", async () => {
        const options = { categories: [{ slug: "edp", name: "Eau de Parfum" }], sizes: [30, 100] };
        apiFetchMock.mockResolvedValueOnce(options as never);
        await expect(finishedGoodsService.filterOptions()).resolves.toEqual(options);
        expect(apiFetchMock.mock.calls).toEqual([["/finished-goods/filter-options"]]);
    });

    it("lets an API error surface without catching it", async () => {
        const failure = new Error("down");
        apiFetchMock.mockRejectedValueOnce(failure);
        await expect(finishedGoodsService.filterOptions()).rejects.toBe(failure);
    });
});
