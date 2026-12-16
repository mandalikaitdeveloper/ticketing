import { afterEach, describe, expect, it, vi } from "vitest";
import type { Mock } from "vitest";

vi.mock("@/lib/api", () => ({
    apiFetch: vi.fn(),
}));

import { apiFetch } from "@/lib/api";
import * as fgGroupingService from "@/features/fg-grouping/fg-grouping.service";

const apiFetchMock = apiFetch as unknown as Mock;

const PAGE = { items: [], total: 0, page: 1, take: 25, query: { page: 1, take: 25 } };

afterEach(() => apiFetchMock.mockReset());

describe("fgGroupingService.list", () => {
    it("GETs /fg-grouping with page and take when no search is set", async () => {
        apiFetchMock.mockResolvedValueOnce(PAGE as never);
        await fgGroupingService.list({ page: 1, take: 25 });
        expect(apiFetchMock.mock.calls).toEqual([["/fg-grouping", { searchParams: { page: 1, take: 25 } }]]);
    });

    it("forwards the search in the same request", async () => {
        apiFetchMock.mockResolvedValueOnce(PAGE as never);
        await fgGroupingService.list({ page: 2, take: 50, search: "rose" });
        expect(apiFetchMock.mock.calls).toEqual([
            ["/fg-grouping", { searchParams: { page: 2, take: 50, search: "rose" } }],
        ]);
    });

    it("omits an absent search instead of sending an empty value", async () => {
        apiFetchMock.mockResolvedValueOnce(PAGE as never);
        await fgGroupingService.list({ page: 1, take: 10, search: undefined });
        expect(apiFetchMock.mock.calls).toEqual([["/fg-grouping", { searchParams: { page: 1, take: 10 } }]]);
    });

    it("returns the page the API sends", async () => {
        const page = { ...PAGE, total: 41 };
        apiFetchMock.mockResolvedValueOnce(page as never);
        await expect(fgGroupingService.list({ page: 1, take: 25 })).resolves.toEqual(page);
    });

    it("lets an API error surface without catching it", async () => {
        const failure = new Error("boom");
        apiFetchMock.mockRejectedValueOnce(failure);
        await expect(fgGroupingService.list({ page: 1, take: 25 })).rejects.toBe(failure);
        expect(apiFetchMock).toHaveBeenCalledTimes(1);
    });
});
