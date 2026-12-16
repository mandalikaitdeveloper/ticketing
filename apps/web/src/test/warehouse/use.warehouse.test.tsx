/** @vitest-environment jsdom */
import type { ReactNode } from "react";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";
import { Provider, createStore } from "jotai";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Mock } from "vitest";

type SearchState = Record<string, unknown>;
type NavigateOptions = { search: (previous: SearchState) => SearchState; replace?: boolean };

// A stateful fake router: navigate applies the search reducer to the current URL search.
let routeSearch: SearchState = {};
const navigate = vi.fn((options: NavigateOptions) => {
    routeSearch = options.search(routeSearch);
});

vi.mock("@tanstack/react-router", () => ({
    useNavigate: () => navigate,
    useSearch: () => routeSearch,
}));

vi.mock("@/features/warehouse/warehouse.service", () => ({
    list: vi.fn(),
    detail: vi.fn(),
}));

import type { QueryWarehouseListDTO } from "@ticketing/shared/warehouse/warehouse.schema";
import { ApiClientError } from "@/lib/api";
import { MakeQueryClient } from "@/lib/query";
import { currentUserAtom } from "@/features/auth/auth.store";
import { makeSession } from "@/test/auth/session.fixture";
import { PERMISSIONS } from "@/shared/permissions";
import * as warehouseService from "@/features/warehouse/warehouse.service";
import { warehouseKeys } from "@/features/warehouse/warehouse.queries";
import {
    useWarehouseAccess,
    useWarehouseDetail,
    useWarehouseTableState,
    useWarehouses,
} from "@/features/warehouse/use.warehouse";

const listMock = warehouseService.list as unknown as Mock;
const detailMock = warehouseService.detail as unknown as Mock;

const BASE: QueryWarehouseListDTO = { page: 1, take: 25, sortBy: "updated_at", sortOrder: "desc" };

const ROW = {
    slug: "gudang-jakarta",
    name: "Gudang Jakarta",
    type: ["FINISH_GOODS"],
    address: "Jl. Industri 1",
    latitude: -6.2,
    longitude: 106.8,
    updated_at: "2026-11-01T00:00:00.000Z",
};

const pageOf = (page: number, items = [ROW], total = 63, take = 25) => ({
    items,
    total,
    page,
    take,
    query: { ...BASE, page, take },
});

beforeEach(() => {
    routeSearch = { ...BASE };
});

afterEach(() => {
    vi.useRealTimers();
    navigate.mockClear();
    listMock.mockReset();
    detailMock.mockReset();
});

describe("useWarehouseTableState", () => {
    it("builds the API query from the URL and leaves absent search and type out", () => {
        routeSearch = { page: 3, take: 50, search: "jakarta", type: "RAW_MATERIAL", sortBy: "name", sortOrder: "asc" };
        const { result } = renderHook(() => useWarehouseTableState());
        expect(result.current.queryParams).toEqual(routeSearch);
        expect(result.current.searchInput).toBe("jakarta");

        routeSearch = { ...BASE, search: undefined, type: undefined };
        const bare = renderHook(() => useWarehouseTableState());
        expect(bare.result.current.queryParams).toEqual(BASE);
    });

    it("debounces the search 500 ms, replaces history, and returns to page 1", () => {
        vi.useFakeTimers();
        routeSearch = { ...BASE, page: 4, take: 50, search: "old", type: "RAW_MATERIAL" };
        const { result, rerender } = renderHook(() => useWarehouseTableState());
        navigate.mockClear();

        act(() => result.current.setSearch("Alpha"));
        act(() => vi.advanceTimersByTime(499));
        expect(navigate).not.toHaveBeenCalled();
        act(() => vi.advanceTimersByTime(1));

        expect(navigate).toHaveBeenCalledTimes(1);
        expect(navigate.mock.calls[0][0].replace).toBe(true);
        expect(routeSearch).toEqual({ ...BASE, page: 1, take: 50, search: "Alpha", type: "RAW_MATERIAL" });
        rerender();
        expect(result.current.queryParams).toEqual({ ...BASE, page: 1, take: 50, search: "Alpha", type: "RAW_MATERIAL" });
    });

    it("commits the trimmed, bounded search and skips a commit that does not change it", () => {
        vi.useFakeTimers();
        const { result } = renderHook(() => useWarehouseTableState());
        navigate.mockClear();

        act(() => result.current.setSearch(`  ${"x".repeat(120)}  `));
        act(() => vi.advanceTimersByTime(500));
        expect(routeSearch.search).toBe("x".repeat(100));

        navigate.mockClear();
        act(() => result.current.setSearch(`${"x".repeat(100)} `));
        act(() => vi.advanceTimersByTime(500));
        expect(navigate).not.toHaveBeenCalled();
    });

    it("applies the type at once as a history entry, returns to page 1, and keeps the other criteria (AC15)", () => {
        routeSearch = { ...BASE, page: 3, take: 50, search: "gudang", sortBy: "name", sortOrder: "asc" };
        const { result } = renderHook(() => useWarehouseTableState());
        navigate.mockClear();

        act(() => result.current.setType("RAW_MATERIAL"));
        expect(navigate.mock.calls[0][0].replace).toBe(false);
        expect(routeSearch).toEqual({
            page: 1,
            take: 50,
            search: "gudang",
            type: "RAW_MATERIAL",
            sortBy: "name",
            sortOrder: "asc",
        });

        act(() => result.current.setType(undefined));
        expect(routeSearch).toMatchObject({ page: 1, type: undefined });
    });

    it("applies a sort option as a history entry and returns to page 1 (AC15)", () => {
        routeSearch = { ...BASE, page: 3, type: "RAW_MATERIAL" };
        const { result } = renderHook(() => useWarehouseTableState());
        navigate.mockClear();

        act(() => result.current.setSort("name:asc"));
        expect(navigate.mock.calls[0][0].replace).toBe(false);
        expect(routeSearch).toEqual({ ...BASE, page: 1, type: "RAW_MATERIAL", sortBy: "name", sortOrder: "asc" });
    });

    it("ignores an unknown sort option", () => {
        const { result } = renderHook(() => useWarehouseTableState());
        navigate.mockClear();
        act(() => result.current.setSort("address:asc"));
        expect(navigate).not.toHaveBeenCalled();
    });

    it("builds a change from the search the router passes, not the rendered one (L163)", () => {
        const { result } = renderHook(() => useWarehouseTableState());
        act(() => result.current.setType("RAW_MATERIAL"));
        const reducer = navigate.mock.calls[0][0].search;
        // A pending navigation already changed the sort: the reducer must keep it.
        expect(reducer({ ...BASE, page: 2, sortBy: "name", sortOrder: "desc" })).toEqual({
            ...BASE,
            page: 1,
            type: "RAW_MATERIAL",
            sortBy: "name",
            sortOrder: "desc",
        });
    });

    it("changes the page as a history entry and keeps every criterion", () => {
        routeSearch = { ...BASE, search: "gudang", type: "RAW_MATERIAL" };
        const { result } = renderHook(() => useWarehouseTableState());
        navigate.mockClear();
        act(() => result.current.setPage(3));
        expect(navigate.mock.calls[0][0].replace).toBe(false);
        expect(routeSearch).toEqual({ ...BASE, page: 3, search: "gudang", type: "RAW_MATERIAL" });
    });

    it("returns to page 1 when the page size changes", () => {
        routeSearch = { ...BASE, page: 3, type: "RAW_MATERIAL" };
        const { result } = renderHook(() => useWarehouseTableState());
        act(() => result.current.setPageSize(100));
        expect(routeSearch).toEqual({ ...BASE, page: 1, take: 100, type: "RAW_MATERIAL" });
    });

    it("clears search, type, and sort, returns to page 1, and keeps the page size (AC16)", () => {
        routeSearch = { page: 4, take: 50, search: "gudang", type: "RAW_MATERIAL", sortBy: "name", sortOrder: "asc" };
        const { result, rerender } = renderHook(() => useWarehouseTableState());
        navigate.mockClear();

        act(() => result.current.resetAll());
        expect(navigate).toHaveBeenCalledTimes(1);
        expect(routeSearch).toEqual({
            page: 1,
            take: 50,
            search: undefined,
            type: undefined,
            sortBy: "updated_at",
            sortOrder: "desc",
        });
        rerender();
        expect(result.current.searchInput).toBe("");
        expect(result.current.queryParams).toEqual({ ...BASE, take: 50 });
        expect(result.current.hasCriteria).toBe(false);
    });

    it("reports active criteria from the URL, a non-default sort, or the typed input", () => {
        routeSearch = { ...BASE, sortBy: "name", sortOrder: "asc" };
        const { result, rerender } = renderHook(() => useWarehouseTableState());
        expect(result.current.hasCriteria).toBe(true);
        act(() => result.current.setSort("updated_at:desc"));
        rerender();
        expect(result.current.hasCriteria).toBe(false);
        act(() => result.current.setSearch("typing"));
        expect(result.current.hasCriteria).toBe(true);
    });

    it("recovers to a valid page by replacing the URL and keeping the criteria (AC20)", () => {
        routeSearch = { ...BASE, page: 3, search: "gudang", type: "RAW_MATERIAL" };
        const { result } = renderHook(() => useWarehouseTableState());
        navigate.mockClear();
        act(() => result.current.recoverPage(1));
        expect(navigate.mock.calls[0][0].replace).toBe(true);
        expect(routeSearch).toEqual({ ...BASE, page: 1, search: "gudang", type: "RAW_MATERIAL" });
    });

    it("follows the URL after browser Back and Forward", () => {
        routeSearch = { ...BASE, page: 2, type: "RAW_MATERIAL" };
        const { result, rerender } = renderHook(() => useWarehouseTableState());
        routeSearch = { ...BASE };
        rerender();
        expect(result.current.queryParams).toEqual(BASE);
        routeSearch = { ...BASE, page: 2, type: "RAW_MATERIAL" };
        rerender();
        expect(result.current.queryParams).toEqual({ ...BASE, page: 2, type: "RAW_MATERIAL" });
    });
});

describe("useWarehouseAccess", () => {
    const access = (permissions: string[] | null, overrides: Parameters<typeof makeSession>[0] = {}) => {
        const store = createStore();
        if (permissions) store.set(currentUserAtom, makeSession({ permissions, ...overrides }));
        const wrapper = ({ children }: { children: ReactNode }) => <Provider store={store}>{children}</Provider>;
        return renderHook(() => useWarehouseAccess(), { wrapper }).result.current;
    };

    it("is pending before the user loads", () => {
        expect(access(null)).toBe("pending");
    });

    it("allows the warehouse read key, a wildcard, and is_system", () => {
        expect(access([PERMISSIONS.ticketing.warehouseRead])).toBe("allowed");
        expect(access(["*"])).toBe("allowed");
        expect(access([], { is_system: true })).toBe("allowed");
    });

    it("denies a user without the key, even with the finished goods key", () => {
        expect(access([PERMISSIONS.ticketing.finishedGoodsRead])).toBe("denied");
        expect(access([])).toBe("denied");
    });
});

describe("useWarehouses", () => {
    const wrapper = (client = MakeQueryClient()) =>
        function Wrapper({ children }: { children: ReactNode }) {
            return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
        };

    it("loads one page with one exact service call", async () => {
        listMock.mockResolvedValueOnce(pageOf(1));
        const params = { ...BASE, search: "gudang", type: "RAW_MATERIAL" as const };
        const { result } = renderHook(() => useWarehouses(params), { wrapper: wrapper() });

        await waitFor(() => expect(result.current.data).toEqual(pageOf(1)));
        expect(listMock.mock.calls).toEqual([[params]]);
        expect(result.current.outOfRange).toBeNull();
    });

    it("sends no request while disabled", async () => {
        renderHook(() => useWarehouses(BASE, { enabled: false }), { wrapper: wrapper() });
        await new Promise((resolve) => setTimeout(resolve, 20));
        expect(listMock).not.toHaveBeenCalled();
    });

    it("does not retry a failure by itself and retries when asked (AC20)", async () => {
        listMock.mockRejectedValueOnce(new ApiClientError(503, "ERP tidak tersedia"));
        const { result } = renderHook(() => useWarehouses(BASE), { wrapper: wrapper() });
        await waitFor(() => expect(result.current.isError).toBe(true));
        await new Promise((resolve) => setTimeout(resolve, 1200));
        expect(listMock).toHaveBeenCalledTimes(1);

        listMock.mockResolvedValueOnce(pageOf(1));
        await act(async () => {
            await result.current.refetch();
        });
        expect(listMock).toHaveBeenCalledTimes(2);
        await waitFor(() => expect(result.current.data?.items).toHaveLength(1));
    });

    it("exposes no rows when a refresh of loaded data fails with 403", async () => {
        listMock.mockResolvedValueOnce(pageOf(1));
        const { result } = renderHook(() => useWarehouses(BASE), { wrapper: wrapper() });
        await waitFor(() => expect(result.current.data?.items).toHaveLength(1));

        listMock.mockRejectedValueOnce(new ApiClientError(403, "Forbidden"));
        await act(async () => {
            await result.current.refetch();
        });
        await waitFor(() => expect(result.current.isError).toBe(true));
        expect(result.current.data).toBeUndefined();
        expect(result.current.error).toBeInstanceOf(ApiClientError);
    });

    it("keeps the previous page visible while the next one loads", async () => {
        listMock.mockResolvedValueOnce(pageOf(1));
        let params = BASE;
        const { result, rerender } = renderHook(() => useWarehouses(params), { wrapper: wrapper() });
        await waitFor(() => expect(result.current.data?.page).toBe(1));

        let release: (value: unknown) => void = () => undefined;
        listMock.mockReturnValueOnce(new Promise((resolve) => (release = resolve)));
        params = { ...BASE, page: 2 };
        rerender();
        expect(result.current.data?.page).toBe(1);
        expect(result.current.isPlaceholderData).toBe(true);
        await act(async () => release(pageOf(2)));
        await waitFor(() => expect(result.current.data?.page).toBe(2));
        expect(result.current.isPlaceholderData).toBe(false);
    });

    it("does not carry the rows of a failed query into the next key", async () => {
        listMock.mockResolvedValueOnce(pageOf(1));
        let params = BASE;
        const { result, rerender } = renderHook(() => useWarehouses(params), { wrapper: wrapper() });
        await waitFor(() => expect(result.current.data?.page).toBe(1));

        listMock.mockRejectedValueOnce(new ApiClientError(403, "Forbidden"));
        await act(async () => {
            await result.current.refetch();
        });
        await waitFor(() => expect(result.current.isError).toBe(true));

        listMock.mockReturnValueOnce(new Promise(() => undefined));
        params = { ...BASE, page: 2 };
        rerender();
        expect(result.current.data).toBeUndefined();
    });

    describe("out-of-range recovery (AC20)", () => {
        it("reports the last valid page and calls onOutOfRange once", async () => {
            listMock.mockResolvedValueOnce(pageOf(3, [], 20));
            const onOutOfRange = vi.fn();
            const params = { ...BASE, page: 3, type: "RAW_MATERIAL" as const };
            const { result, rerender } = renderHook(() => useWarehouses(params, { onOutOfRange }), {
                wrapper: wrapper(),
            });
            await waitFor(() => expect(onOutOfRange).toHaveBeenCalledTimes(1));
            expect(onOutOfRange).toHaveBeenCalledWith(1);
            expect(result.current.outOfRange).toBe(1);
            rerender();
            rerender();
            expect(onOutOfRange).toHaveBeenCalledTimes(1);
        });

        it("uses page 1 when the total is zero", async () => {
            listMock.mockResolvedValueOnce(pageOf(4, [], 0));
            const onOutOfRange = vi.fn();
            renderHook(() => useWarehouses({ ...BASE, page: 4 }, { onOutOfRange }), { wrapper: wrapper() });
            await waitFor(() => expect(onOutOfRange).toHaveBeenCalledWith(1));
        });

        it("does not call onOutOfRange for a valid page or an empty page 1", async () => {
            listMock.mockResolvedValueOnce(pageOf(1, [], 0));
            const onOutOfRange = vi.fn();
            const { result } = renderHook(() => useWarehouses(BASE, { onOutOfRange }), { wrapper: wrapper() });
            await waitFor(() => expect(result.current.data?.total).toBe(0));
            expect(onOutOfRange).not.toHaveBeenCalled();
            expect(result.current.outOfRange).toBeNull();
        });

        it("ignores a stale out-of-range response that arrives after the URL moved on", async () => {
            let releaseStale: (value: unknown) => void = () => undefined;
            listMock.mockReturnValueOnce(new Promise((resolve) => (releaseStale = resolve)));
            listMock.mockResolvedValueOnce(pageOf(1));
            const onOutOfRange = vi.fn();
            let params = { ...BASE, page: 3 };
            const { result, rerender } = renderHook(() => useWarehouses(params, { onOutOfRange }), {
                wrapper: wrapper(),
            });

            params = BASE;
            rerender();
            await waitFor(() => expect(result.current.data?.page).toBe(1));

            await act(async () => releaseStale(pageOf(3, [], 20)));
            expect(onOutOfRange).not.toHaveBeenCalled();
            expect(result.current.data?.page).toBe(1);
        });
    });
});

describe("useWarehouseDetail", () => {
    const wrapper = (client = MakeQueryClient()) =>
        function Wrapper({ children }: { children: ReactNode }) {
            return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
        };

    const DETAIL = { ...ROW, stock_role: "STANDARD", created_at: "2026-10-01T00:00:00.000Z", outlets: [] };

    it("loads one warehouse with one exact service call", async () => {
        detailMock.mockResolvedValueOnce(DETAIL);
        const { result } = renderHook(() => useWarehouseDetail("gudang-jakarta"), { wrapper: wrapper() });
        await waitFor(() => expect(result.current.data).toEqual(DETAIL));
        expect(detailMock.mock.calls).toEqual([["gudang-jakarta"]]);
    });

    it("sends no request while disabled", async () => {
        renderHook(() => useWarehouseDetail("gudang-jakarta", { enabled: false }), { wrapper: wrapper() });
        await new Promise((resolve) => setTimeout(resolve, 20));
        expect(detailMock).not.toHaveBeenCalled();
    });

    it("keeps a 404 as an error and repeats the read only when asked (AC22)", async () => {
        detailMock.mockRejectedValueOnce(new ApiClientError(404, "Gudang tidak ditemukan"));
        const { result } = renderHook(() => useWarehouseDetail("gudang-jakarta"), { wrapper: wrapper() });
        await waitFor(() => expect(result.current.isError).toBe(true));
        expect(result.current.data).toBeUndefined();
        await new Promise((resolve) => setTimeout(resolve, 1200));
        expect(detailMock).toHaveBeenCalledTimes(1);

        detailMock.mockResolvedValueOnce(DETAIL);
        await act(async () => {
            await result.current.refetch();
        });
        expect(detailMock).toHaveBeenCalledTimes(2);
        await waitFor(() => expect(result.current.data).toEqual(DETAIL));
    });

    it("does not show the detail of the previous slug while the next one loads", async () => {
        detailMock.mockResolvedValueOnce(DETAIL);
        let slug = "gudang-jakarta";
        const { result, rerender } = renderHook(() => useWarehouseDetail(slug), { wrapper: wrapper() });
        await waitFor(() => expect(result.current.data?.slug).toBe("gudang-jakarta"));

        detailMock.mockReturnValueOnce(new Promise(() => undefined));
        slug = "gudang-bandung";
        rerender();
        expect(result.current.data).toBeUndefined();
    });
});

describe("warehouse reads after an auth denial (ui.md: Hide prior data)", () => {
    const wrapper = (client = MakeQueryClient()) =>
        function Wrapper({ children }: { children: ReactNode }) {
            return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
        };

    const DETAIL = { ...ROW, stock_role: "STANDARD", created_at: "2026-10-01T00:00:00.000Z", outlets: [] };
    const OTHER_PAGE = { ...BASE, page: 2 };

    it.each([401, 403])("drops the cached warehouse queries and stops the list read after a %i", async (status) => {
        const client = MakeQueryClient();
        client.setQueryData(warehouseKeys.detail("gudang-jakarta"), DETAIL);
        client.setQueryData(warehouseKeys.list(OTHER_PAGE), pageOf(2));
        listMock.mockRejectedValueOnce(new ApiClientError(status, "denied"));
        const { result, rerender } = renderHook(() => useWarehouses(BASE), { wrapper: wrapper(client) });

        await waitFor(() => expect(result.current.isError).toBe(true));
        await waitFor(() => expect(client.getQueryData(warehouseKeys.detail("gudang-jakarta"))).toBeUndefined());
        expect(client.getQueryData(warehouseKeys.list(OTHER_PAGE))).toBeUndefined();
        // The failed query stays: it holds the denial and does not refetch in a loop.
        expect(client.getQueryState(warehouseKeys.list(BASE))?.status).toBe("error");

        await new Promise((resolve) => setTimeout(resolve, 100));
        rerender();
        await new Promise((resolve) => setTimeout(resolve, 100));
        expect(listMock).toHaveBeenCalledTimes(1);
        expect(result.current.data).toBeUndefined();
    });

    it.each([401, 403])("drops the cached warehouse queries and stops the detail read after a %i", async (status) => {
        const client = MakeQueryClient();
        client.setQueryData(warehouseKeys.list(BASE), pageOf(1));
        client.setQueryData(warehouseKeys.detail("gudang-bandung"), DETAIL);
        detailMock.mockRejectedValueOnce(new ApiClientError(status, "denied"));
        const { result, rerender } = renderHook(() => useWarehouseDetail("gudang-jakarta"), {
            wrapper: wrapper(client),
        });

        await waitFor(() => expect(result.current.isError).toBe(true));
        await waitFor(() => expect(client.getQueryData(warehouseKeys.list(BASE))).toBeUndefined());
        expect(client.getQueryData(warehouseKeys.detail("gudang-bandung"))).toBeUndefined();
        expect(client.getQueryState(warehouseKeys.detail("gudang-jakarta"))?.status).toBe("error");

        await new Promise((resolve) => setTimeout(resolve, 100));
        rerender();
        await new Promise((resolve) => setTimeout(resolve, 100));
        expect(detailMock).toHaveBeenCalledTimes(1);
    });

    it("keeps the other cached warehouse queries after a plain upstream failure", async () => {
        const client = MakeQueryClient();
        client.setQueryData(warehouseKeys.detail("gudang-jakarta"), DETAIL);
        listMock.mockRejectedValueOnce(new ApiClientError(503, "ERP tidak tersedia"));
        const { result } = renderHook(() => useWarehouses(BASE), { wrapper: wrapper(client) });

        await waitFor(() => expect(result.current.isError).toBe(true));
        await new Promise((resolve) => setTimeout(resolve, 100));
        expect(client.getQueryData(warehouseKeys.detail("gudang-jakarta"))).toEqual(DETAIL);
    });
});
