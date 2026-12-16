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

vi.mock("@/features/outlet/outlet.service", () => ({
    list: vi.fn(),
    detail: vi.fn(),
}));

import type { QueryOutletListDTO } from "@ticketing/shared/outlet/outlet.schema";
import { ApiClientError } from "@/lib/api";
import { MakeQueryClient } from "@/lib/query";
import { currentUserAtom } from "@/features/auth/auth.store";
import { makeSession } from "@/test/auth/session.fixture";
import { PERMISSIONS } from "@/shared/permissions";
import * as outletService from "@/features/outlet/outlet.service";
import { outletKeys } from "@/features/outlet/outlet.queries";
import { useOutletAccess, useOutletDetail, useOutletTableState, useOutlets } from "@/features/outlet/use.outlet";

const listMock = outletService.list as unknown as Mock;
const detailMock = outletService.detail as unknown as Mock;

const BASE: QueryOutletListDTO = { page: 1, take: 25, sortBy: "updated_at", sortOrder: "desc" };

const ROW = {
    slug: "outlet-satu",
    code: "OUT-001",
    name: "Outlet Satu",
    type: "RETAIL",
    phone: "021123",
    updated_at: "2026-11-01T00:00:00.000Z",
    suppliers: [],
};

const pageOf = (page: number, items = [ROW], total = 63, take = 25) => ({
    items,
    total,
    page,
    take,
    query: { ...BASE, page, take },
});

const wrapper = (client = MakeQueryClient()) =>
    function Wrapper({ children }: { children: ReactNode }) {
        return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
    };

beforeEach(() => {
    routeSearch = { ...BASE };
});

afterEach(() => {
    vi.useRealTimers();
    navigate.mockClear();
    listMock.mockReset();
    detailMock.mockReset();
});

describe("useOutletTableState", () => {
    it("builds the API query from the URL and leaves absent search and type out", () => {
        routeSearch = { page: 3, take: 50, search: "mall", type: "POPUP", sortBy: "code", sortOrder: "asc" };
        const { result } = renderHook(() => useOutletTableState());
        expect(result.current.queryParams).toEqual(routeSearch);
        expect(result.current.searchInput).toBe("mall");

        routeSearch = { ...BASE, search: undefined, type: undefined };
        const bare = renderHook(() => useOutletTableState());
        expect(bare.result.current.queryParams).toEqual(BASE);
    });

    it("debounces the search 500 ms, replaces history, and returns to page 1 (AC9)", () => {
        vi.useFakeTimers();
        routeSearch = { ...BASE, page: 4, take: 50, search: "old", type: "POPUP" };
        const { result, rerender } = renderHook(() => useOutletTableState());
        navigate.mockClear();

        act(() => result.current.setSearch("Alpha"));
        act(() => vi.advanceTimersByTime(499));
        expect(navigate).not.toHaveBeenCalled();
        act(() => vi.advanceTimersByTime(1));

        expect(navigate).toHaveBeenCalledTimes(1);
        expect(navigate.mock.calls[0][0].replace).toBe(true);
        expect(routeSearch).toEqual({ ...BASE, page: 1, take: 50, search: "Alpha", type: "POPUP" });
        rerender();
        expect(result.current.queryParams).toEqual({ ...BASE, page: 1, take: 50, search: "Alpha", type: "POPUP" });
    });

    it("commits the trimmed, bounded search and skips a commit that does not change it", () => {
        vi.useFakeTimers();
        const { result } = renderHook(() => useOutletTableState());
        navigate.mockClear();

        act(() => result.current.setSearch(`  ${"x".repeat(120)}  `));
        act(() => vi.advanceTimersByTime(500));
        expect(routeSearch.search).toBe("x".repeat(100));

        navigate.mockClear();
        act(() => result.current.setSearch(`${"x".repeat(100)} `));
        act(() => vi.advanceTimersByTime(500));
        expect(navigate).not.toHaveBeenCalled();
    });

    it("applies the type at once as a history entry, returns to page 1, and keeps the other criteria (AC10, AC15)", () => {
        routeSearch = { ...BASE, page: 3, take: 50, search: "mall", sortBy: "name", sortOrder: "asc" };
        const { result } = renderHook(() => useOutletTableState());
        navigate.mockClear();

        act(() => result.current.setType("POPUP"));
        expect(navigate.mock.calls[0][0].replace).toBe(false);
        expect(routeSearch).toEqual({ page: 1, take: 50, search: "mall", type: "POPUP", sortBy: "name", sortOrder: "asc" });

        act(() => result.current.setType(undefined));
        expect(routeSearch).toMatchObject({ page: 1, type: undefined });
    });

    it("sorts a new column ascending as a history entry and returns to page 1 (AC11, AC15)", () => {
        routeSearch = { ...BASE, page: 3, type: "POPUP" };
        const { result } = renderHook(() => useOutletTableState());
        navigate.mockClear();

        act(() => result.current.setSort("code"));
        expect(navigate.mock.calls[0][0].replace).toBe(false);
        expect(routeSearch).toEqual({ ...BASE, page: 1, type: "POPUP", sortBy: "code", sortOrder: "asc" });
    });

    it("flips the order when the active column is clicked again", () => {
        routeSearch = { ...BASE, sortBy: "code", sortOrder: "asc" };
        const { result } = renderHook(() => useOutletTableState());
        act(() => result.current.setSort("code"));
        expect(routeSearch).toMatchObject({ page: 1, sortBy: "code", sortOrder: "desc" });
    });

    it("ignores a column that is not a sort key", () => {
        const { result } = renderHook(() => useOutletTableState());
        navigate.mockClear();
        act(() => result.current.setSort("phone"));
        expect(navigate).not.toHaveBeenCalled();
    });

    it("builds a change from the search the router passes, not the rendered one (L163)", () => {
        const { result } = renderHook(() => useOutletTableState());
        act(() => result.current.setType("POPUP"));
        const reducer = navigate.mock.calls[0][0].search;
        expect(reducer({ ...BASE, page: 2, sortBy: "name", sortOrder: "desc" })).toEqual({
            ...BASE,
            page: 1,
            type: "POPUP",
            sortBy: "name",
            sortOrder: "desc",
        });
    });

    it("changes the page as a history entry and keeps every criterion", () => {
        routeSearch = { ...BASE, search: "mall", type: "POPUP" };
        const { result } = renderHook(() => useOutletTableState());
        navigate.mockClear();
        act(() => result.current.setPage(3));
        expect(navigate.mock.calls[0][0].replace).toBe(false);
        expect(routeSearch).toEqual({ ...BASE, page: 3, search: "mall", type: "POPUP" });
    });

    it("returns to page 1 when the page size changes", () => {
        routeSearch = { ...BASE, page: 3, type: "POPUP" };
        const { result } = renderHook(() => useOutletTableState());
        act(() => result.current.setPageSize(100));
        expect(routeSearch).toEqual({ ...BASE, page: 1, take: 100, type: "POPUP" });
    });

    it("clears search, type, and sort, returns to page 1, and keeps the page size (AC16)", () => {
        routeSearch = { page: 4, take: 50, search: "mall", type: "POPUP", sortBy: "name", sortOrder: "asc" };
        const { result, rerender } = renderHook(() => useOutletTableState());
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
        const { result, rerender } = renderHook(() => useOutletTableState());
        expect(result.current.hasCriteria).toBe(true);
        act(() => result.current.setSort("updated_at"));
        act(() => result.current.setSort("updated_at"));
        rerender();
        expect(result.current.hasCriteria).toBe(false);
        act(() => result.current.setSearch("typing"));
        expect(result.current.hasCriteria).toBe(true);
    });

    it("recovers to a valid page by replacing the URL and keeping the criteria (AC21)", () => {
        routeSearch = { ...BASE, page: 3, search: "mall", type: "POPUP" };
        const { result } = renderHook(() => useOutletTableState());
        navigate.mockClear();
        act(() => result.current.recoverPage(1));
        expect(navigate.mock.calls[0][0].replace).toBe(true);
        expect(routeSearch).toEqual({ ...BASE, page: 1, search: "mall", type: "POPUP" });
    });

    it("follows the URL after browser Back and Forward", () => {
        routeSearch = { ...BASE, page: 2, type: "POPUP" };
        const { result, rerender } = renderHook(() => useOutletTableState());
        routeSearch = { ...BASE };
        rerender();
        expect(result.current.queryParams).toEqual(BASE);
        routeSearch = { ...BASE, page: 2, type: "POPUP" };
        rerender();
        expect(result.current.queryParams).toEqual({ ...BASE, page: 2, type: "POPUP" });
    });
});

describe("useOutletAccess", () => {
    const access = (permissions: string[] | null, overrides: Parameters<typeof makeSession>[0] = {}) => {
        const store = createStore();
        if (permissions) store.set(currentUserAtom, makeSession({ permissions, ...overrides }));
        const storeWrapper = ({ children }: { children: ReactNode }) => <Provider store={store}>{children}</Provider>;
        return renderHook(() => useOutletAccess(), { wrapper: storeWrapper }).result.current;
    };

    it("is pending before the user loads", () => {
        expect(access(null)).toBe("pending");
    });

    it("allows the outlet read key, a wildcard, and is_system", () => {
        expect(access([PERMISSIONS.ticketing.outletRead])).toBe("allowed");
        expect(access(["*"])).toBe("allowed");
        expect(access([], { is_system: true })).toBe("allowed");
    });

    it("denies a user without the key, even with the warehouse key (AC25)", () => {
        expect(access([PERMISSIONS.ticketing.warehouseRead])).toBe("denied");
        expect(access([])).toBe("denied");
    });
});

describe("useOutlets", () => {
    it("loads one page with one exact service call", async () => {
        listMock.mockResolvedValueOnce(pageOf(1));
        const params = { ...BASE, search: "outlet", type: "RETAIL" as const };
        const { result } = renderHook(() => useOutlets(params), { wrapper: wrapper() });

        await waitFor(() => expect(result.current.data).toEqual(pageOf(1)));
        expect(listMock.mock.calls).toEqual([[params]]);
        expect(result.current.outOfRange).toBeNull();
    });

    it("sends no request while disabled", async () => {
        renderHook(() => useOutlets(BASE, { enabled: false }), { wrapper: wrapper() });
        await new Promise((resolve) => setTimeout(resolve, 20));
        expect(listMock).not.toHaveBeenCalled();
    });

    it("does not retry a failure by itself and retries when asked (AC21)", async () => {
        listMock.mockRejectedValueOnce(new ApiClientError(503, "ERP tidak tersedia"));
        const { result } = renderHook(() => useOutlets(BASE), { wrapper: wrapper() });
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
        const { result } = renderHook(() => useOutlets(BASE), { wrapper: wrapper() });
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
        const { result, rerender } = renderHook(() => useOutlets(params), { wrapper: wrapper() });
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

    describe("out-of-range recovery (AC21)", () => {
        it("reports the last valid page and calls onOutOfRange once", async () => {
            listMock.mockResolvedValueOnce(pageOf(3, [], 20));
            const onOutOfRange = vi.fn();
            const params = { ...BASE, page: 3, type: "POPUP" as const };
            const { result, rerender } = renderHook(() => useOutlets(params, { onOutOfRange }), { wrapper: wrapper() });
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
            renderHook(() => useOutlets({ ...BASE, page: 4 }, { onOutOfRange }), { wrapper: wrapper() });
            await waitFor(() => expect(onOutOfRange).toHaveBeenCalledWith(1));
        });

        it("does not call onOutOfRange for a valid page or an empty page 1", async () => {
            listMock.mockResolvedValueOnce(pageOf(1, [], 0));
            const onOutOfRange = vi.fn();
            const { result } = renderHook(() => useOutlets(BASE, { onOutOfRange }), { wrapper: wrapper() });
            await waitFor(() => expect(result.current.data?.total).toBe(0));
            expect(onOutOfRange).not.toHaveBeenCalled();
            expect(result.current.outOfRange).toBeNull();
        });
    });
});

describe("useOutletDetail", () => {
    const DETAIL = {
        ...ROW,
        address: "Jl. Satu",
        latitude: -6.2,
        longitude: 106.8,
        created_at: "2026-10-01T00:00:00.000Z",
    };

    it("loads one outlet with one exact service call", async () => {
        detailMock.mockResolvedValueOnce(DETAIL);
        const { result } = renderHook(() => useOutletDetail("OUT-001"), { wrapper: wrapper() });
        await waitFor(() => expect(result.current.data).toEqual(DETAIL));
        expect(detailMock.mock.calls).toEqual([["OUT-001"]]);
    });

    it("sends no request while disabled", async () => {
        renderHook(() => useOutletDetail("OUT-001", { enabled: false }), { wrapper: wrapper() });
        await new Promise((resolve) => setTimeout(resolve, 20));
        expect(detailMock).not.toHaveBeenCalled();
    });

    it("keeps a 404 as an error and repeats the read only when asked (AC22)", async () => {
        detailMock.mockRejectedValueOnce(new ApiClientError(404, "Outlet tidak ditemukan"));
        const { result } = renderHook(() => useOutletDetail("OUT-001"), { wrapper: wrapper() });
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

    it("does not show the detail of the previous code while the next one loads", async () => {
        detailMock.mockResolvedValueOnce(DETAIL);
        let code = "OUT-001";
        const { result, rerender } = renderHook(() => useOutletDetail(code), { wrapper: wrapper() });
        await waitFor(() => expect(result.current.data?.code).toBe("OUT-001"));

        detailMock.mockReturnValueOnce(new Promise(() => undefined));
        code = "OUT-002";
        rerender();
        expect(result.current.data).toBeUndefined();
    });
});

describe("outlet reads after an auth denial (ui.md: drop cached outlet reads)", () => {
    const DETAIL = { ...ROW, address: null, latitude: null, longitude: null, created_at: "2026-10-01T00:00:00.000Z" };
    const OTHER_PAGE = { ...BASE, page: 2 };

    it.each([401, 403])("drops the cached outlet queries and stops the list read after a %i", async (status) => {
        const client = MakeQueryClient();
        client.setQueryData(outletKeys.detail("OUT-001"), DETAIL);
        client.setQueryData(outletKeys.list(OTHER_PAGE), pageOf(2));
        listMock.mockRejectedValueOnce(new ApiClientError(status, "denied"));
        const { result, rerender } = renderHook(() => useOutlets(BASE), { wrapper: wrapper(client) });

        await waitFor(() => expect(result.current.isError).toBe(true));
        await waitFor(() => expect(client.getQueryData(outletKeys.detail("OUT-001"))).toBeUndefined());
        expect(client.getQueryData(outletKeys.list(OTHER_PAGE))).toBeUndefined();
        expect(client.getQueryState(outletKeys.list(BASE))?.status).toBe("error");

        await new Promise((resolve) => setTimeout(resolve, 100));
        rerender();
        await new Promise((resolve) => setTimeout(resolve, 100));
        expect(listMock).toHaveBeenCalledTimes(1);
        expect(result.current.data).toBeUndefined();
    });

    it.each([401, 403])("drops the cached outlet queries and stops the detail read after a %i", async (status) => {
        const client = MakeQueryClient();
        client.setQueryData(outletKeys.list(BASE), pageOf(1));
        client.setQueryData(outletKeys.detail("OUT-002"), DETAIL);
        detailMock.mockRejectedValueOnce(new ApiClientError(status, "denied"));
        const { result, rerender } = renderHook(() => useOutletDetail("OUT-001"), { wrapper: wrapper(client) });

        await waitFor(() => expect(result.current.isError).toBe(true));
        await waitFor(() => expect(client.getQueryData(outletKeys.list(BASE))).toBeUndefined());
        expect(client.getQueryData(outletKeys.detail("OUT-002"))).toBeUndefined();
        expect(client.getQueryState(outletKeys.detail("OUT-001"))?.status).toBe("error");

        await new Promise((resolve) => setTimeout(resolve, 100));
        rerender();
        await new Promise((resolve) => setTimeout(resolve, 100));
        expect(detailMock).toHaveBeenCalledTimes(1);
    });

    it("keeps the other cached outlet queries after a plain upstream failure", async () => {
        const client = MakeQueryClient();
        client.setQueryData(outletKeys.detail("OUT-001"), DETAIL);
        listMock.mockRejectedValueOnce(new ApiClientError(503, "ERP tidak tersedia"));
        const { result } = renderHook(() => useOutlets(BASE), { wrapper: wrapper(client) });

        await waitFor(() => expect(result.current.isError).toBe(true));
        await new Promise((resolve) => setTimeout(resolve, 100));
        expect(client.getQueryData(outletKeys.detail("OUT-001"))).toEqual(DETAIL);
    });
});
