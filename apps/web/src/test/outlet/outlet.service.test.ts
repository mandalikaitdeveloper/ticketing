import { afterEach, describe, expect, it, vi } from "vitest";
import type { Mock } from "vitest";

vi.mock("@/lib/api", () => ({
    apiFetch: vi.fn(),
}));

import { apiFetch } from "@/lib/api";
import * as outletService from "@/features/outlet/outlet.service";

const apiFetchMock = apiFetch as unknown as Mock;

const PAGE = { items: [], total: 0, page: 1, take: 25, query: { page: 1, take: 25, sortBy: "updated_at", sortOrder: "desc" } };

afterEach(() => apiFetchMock.mockReset());

describe("outletService.list", () => {
    it("GETs /outlets with page, take, and the sort pair when no criterion is set", async () => {
        apiFetchMock.mockResolvedValueOnce(PAGE as never);
        await outletService.list({ page: 1, take: 25, sortBy: "updated_at", sortOrder: "desc" });
        expect(apiFetchMock.mock.calls).toEqual([
            ["/outlets", { searchParams: { page: 1, take: 25, sortBy: "updated_at", sortOrder: "desc" } }],
        ]);
    });

    it("forwards search, type, and sort in one request", async () => {
        apiFetchMock.mockResolvedValueOnce(PAGE as never);
        await outletService.list({ page: 3, take: 50, search: "mall", type: "POPUP", sortBy: "code", sortOrder: "asc" });
        expect(apiFetchMock.mock.calls).toEqual([
            [
                "/outlets",
                { searchParams: { page: 3, take: 50, search: "mall", type: "POPUP", sortBy: "code", sortOrder: "asc" } },
            ],
        ]);
    });

    it("omits absent search and type instead of sending empty values", async () => {
        apiFetchMock.mockResolvedValueOnce(PAGE as never);
        await outletService.list({
            page: 1,
            take: 10,
            search: undefined,
            type: undefined,
            sortBy: "name",
            sortOrder: "asc",
        });
        expect(apiFetchMock.mock.calls).toEqual([
            ["/outlets", { searchParams: { page: 1, take: 10, sortBy: "name", sortOrder: "asc" } }],
        ]);
    });

    it("returns the page the API sends", async () => {
        const page = { ...PAGE, total: 32 };
        apiFetchMock.mockResolvedValueOnce(page as never);
        await expect(
            outletService.list({ page: 1, take: 25, sortBy: "updated_at", sortOrder: "desc" }),
        ).resolves.toEqual(page);
    });

    it("lets an API error surface without catching it", async () => {
        const failure = new Error("boom");
        apiFetchMock.mockRejectedValueOnce(failure);
        await expect(
            outletService.list({ page: 1, take: 25, sortBy: "updated_at", sortOrder: "desc" }),
        ).rejects.toBe(failure);
        expect(apiFetchMock).toHaveBeenCalledTimes(1);
    });
});

describe("outletService.detail", () => {
    it("GETs /outlets/:code without a query", async () => {
        const detail = { code: "OUT-001", name: "Outlet Satu" };
        apiFetchMock.mockResolvedValueOnce(detail as never);
        await expect(outletService.detail("OUT-001")).resolves.toEqual(detail);
        expect(apiFetchMock.mock.calls).toEqual([["/outlets/OUT-001"]]);
    });

    it("encodes the code as one path segment", async () => {
        apiFetchMock.mockResolvedValueOnce({} as never);
        await outletService.detail("../warehouses?x=1#y/z");
        expect(apiFetchMock.mock.calls).toEqual([["/outlets/..%2Fwarehouses%3Fx%3D1%23y%2Fz"]]);
    });

    it("lets an API error surface without catching it", async () => {
        const failure = new Error("down");
        apiFetchMock.mockRejectedValueOnce(failure);
        await expect(outletService.detail("OUT-001")).rejects.toBe(failure);
        expect(apiFetchMock).toHaveBeenCalledTimes(1);
    });
});
