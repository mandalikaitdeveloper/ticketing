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

vi.mock("@/features/fg-grouping/fg-grouping.service", () => ({
    list: vi.fn(),
}));

import type { QueryFgGroupingDTO } from "@ticketing/shared/fg-grouping/fg-grouping.schema";
import { ApiClientError } from "@/lib/api";
import { MakeQueryClient } from "@/lib/query";
import { currentUserAtom } from "@/features/auth/auth.store";
import { makeSession } from "@/test/auth/session.fixture";
import { PERMISSIONS } from "@/shared/permissions";
import * as fgGroupingService from "@/features/fg-grouping/fg-grouping.service";
import { fgGroupingKeys } from "@/features/fg-grouping/fg-grouping.queries";
import {
    useFgGroupingAccess,
    useFgGroupingTableState,
    useFgGroups,
} from "@/features/fg-grouping/use.fg-grouping";

const listMock = fgGroupingService.list as unknown as Mock;

const BASE: QueryFgGroupingDTO = { page: 1, take: 25 };

const ITEM = {
    kind: "GROUP",
    id: "5b0f6a5e-37c1-4a53-9d63-7c6f5f1b6f10",
    name: "Alpha",
    member_count: 1,
    members: [{ slug: "fg-009", code: "FG-009", name: "Alpha 100ml", role: "MAIN_BOTTLE", status: "ACTIVE" }],
};

const pageOf = (page: number, items = [ITEM], total = 41, take = 25) => ({
    items,
    total,
    page,
    take,
    query: { page, take },
});

beforeEach(() => {
    routeSearch = { ...BASE };
});

afterEach(() => {
    vi.useRealTimers();
    navigate.mockClear();
    listMock.mockReset();
});

describe("useFgGroupingTableState", () => {
    it("builds the API query from the URL and leaves an absent search out", () => {
        routeSearch = { page: 3, take: 50, search: "rose" };
        const { result } = renderHook(() => useFgGroupingTableState());
        expect(result.current.queryParams).toEqual({ page: 3, take: 50, search: "rose" });
        expect(result.current.searchInput).toBe("rose");

        routeSearch = { ...BASE, search: undefined };
        const bare = renderHook(() => useFgGroupingTableState());
        expect(bare.result.current.queryParams).toEqual(BASE);
    });

    it("debounces the search 500 ms, replaces history, and returns to page 1 (AC14)", () => {
        vi.useFakeTimers();
        routeSearch = { ...BASE, page: 4, take: 50, search: "old" };
        const { result, rerender } = renderHook(() => useFgGroupingTableState());
        navigate.mockClear();

        act(() => result.current.setSearch("Alpha"));
        act(() => vi.advanceTimersByTime(499));
        expect(navigate).not.toHaveBeenCalled();
        act(() => vi.advanceTimersByTime(1));

        expect(navigate).toHaveBeenCalledTimes(1);
        expect(navigate.mock.calls[0][0].replace).toBe(true);
        expect(routeSearch).toEqual({ page: 1, take: 50, search: "Alpha" });
        rerender();
        expect(result.current.queryParams).toEqual({ page: 1, take: 50, search: "Alpha" });
    });

    it("commits the trimmed, bounded search and skips a commit that does not change it", () => {
        vi.useFakeTimers();
        const { result } = renderHook(() => useFgGroupingTableState());
        navigate.mockClear();

        act(() => result.current.setSearch(`  ${"x".repeat(120)}  `));
        act(() => vi.advanceTimersByTime(500));
        expect(routeSearch.search).toBe("x".repeat(100));

        navigate.mockClear();
        act(() => result.current.setSearch(`${"x".repeat(100)} `));
        act(() => vi.advanceTimersByTime(500));
        expect(navigate).not.toHaveBeenCalled();
    });

    it("changes the page as a history entry and keeps the search and size", () => {
        routeSearch = { ...BASE, take: 50, search: "rose" };
        const { result } = renderHook(() => useFgGroupingTableState());
        navigate.mockClear();
        act(() => result.current.setPage(3));
        expect(navigate.mock.calls[0][0].replace).toBe(false);
        expect(routeSearch).toEqual({ page: 3, take: 50, search: "rose" });
    });

    it("returns to page 1 when the page size changes and keeps the search (AC16)", () => {
        routeSearch = { ...BASE, page: 3, search: "rose" };
        const { result } = renderHook(() => useFgGroupingTableState());
        navigate.mockClear();
        act(() => result.current.setPageSize(100));
        expect(navigate.mock.calls[0][0].replace).toBe(false);
        expect(routeSearch).toEqual({ page: 1, take: 100, search: "rose" });
    });

    it("builds a change from the search the router passes, not the rendered one (L163)", () => {
        const { result } = renderHook(() => useFgGroupingTableState());
        act(() => result.current.setPageSize(50));
        const reducer = navigate.mock.calls[0][0].search;
        // A pending navigation already added a search: the reducer must keep it.
        expect(reducer({ page: 2, take: 25, search: "rose" })).toEqual({ page: 1, take: 50, search: "rose" });
    });

    it("clears the search, returns to page 1, and keeps the page size (AC16)", () => {
        routeSearch = { page: 4, take: 50, search: "rose" };
        const { result, rerender } = renderHook(() => useFgGroupingTableState());
        navigate.mockClear();

        act(() => result.current.resetAll());
        expect(navigate).toHaveBeenCalledTimes(1);
        expect(routeSearch).toEqual({ page: 1, take: 50, search: undefined });
        rerender();
        expect(result.current.searchInput).toBe("");
        expect(result.current.queryParams).toEqual({ page: 1, take: 50 });
        expect(result.current.hasCriteria).toBe(false);
    });

    it("reports an active search from the URL or the typed input", () => {
        routeSearch = { ...BASE, search: "rose" };
        const { result } = renderHook(() => useFgGroupingTableState());
        expect(result.current.hasCriteria).toBe(true);

        routeSearch = { ...BASE };
        const bare = renderHook(() => useFgGroupingTableState());
        expect(bare.result.current.hasCriteria).toBe(false);
        act(() => bare.result.current.setSearch("typing"));
        expect(bare.result.current.hasCriteria).toBe(true);
    });

    it("recovers to a valid page by replacing the URL and keeping search and size (AC20)", () => {
        routeSearch = { page: 5, take: 25, search: "rose" };
        const { result } = renderHook(() => useFgGroupingTableState());
        navigate.mockClear();
        act(() => result.current.recoverPage(2));
        expect(navigate.mock.calls[0][0].replace).toBe(true);
        expect(routeSearch).toEqual({ page: 2, take: 25, search: "rose" });
    });

    it("follows the URL after a reload, Back, and Forward (AC16)", () => {
        routeSearch = { page: 2, take: 25, search: "rose" };
        const { result, rerender } = renderHook(() => useFgGroupingTableState());
        expect(result.current.queryParams).toEqual({ page: 2, take: 25, search: "rose" });
        routeSearch = { ...BASE };
        rerender();
        expect(result.current.queryParams).toEqual(BASE);
        routeSearch = { page: 2, take: 25, search: "rose" };
        rerender();
        expect(result.current.queryParams).toEqual({ page: 2, take: 25, search: "rose" });
    });
});

describe("useFgGroupingAccess", () => {
    const access = (permissions: string[] | null, overrides: Parameters<typeof makeSession>[0] = {}) => {
        const store = createStore();
        if (permissions) store.set(currentUserAtom, makeSession({ permissions, ...overrides }));
        const wrapper = ({ children }: { children: ReactNode }) => <Provider store={store}>{children}</Provider>;
        return renderHook(() => useFgGroupingAccess(), { wrapper }).result.current;
    };

    it("is pending before the user loads", () => {
        expect(access(null)).toBe("pending");
    });

    it("allows the fg-grouping read key, a wildcard, and is_system", () => {
        expect(access([PERMISSIONS.ticketing.fgGroupingRead])).toBe("allowed");
        expect(access(["*"])).toBe("allowed");
        expect(access([], { is_system: true })).toBe("allowed");
    });

    it("denies a user without the key, even with another read key (AC4)", () => {
        expect(access([PERMISSIONS.ticketing.finishedGoodsRead, PERMISSIONS.ticketing.warehouseRead])).toBe("denied");
        expect(access([])).toBe("denied");
    });
});

describe("useFgGroups", () => {
    const wrapper = (client = MakeQueryClient()) =>
        function Wrapper({ children }: { children: ReactNode }) {
            return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
        };

    it("loads one page with one exact service call", async () => {
        listMock.mockResolvedValueOnce(pageOf(1));
        const params = { ...BASE, search: "rose" };
        const { result } = renderHook(() => useFgGroups(params), { wrapper: wrapper() });

        await waitFor(() => expect(result.current.data).toEqual(pageOf(1)));
        expect(listMock.mock.calls).toEqual([[params]]);
        expect(result.current.outOfRange).toBeNull();
    });

    it("sends no request while disabled", async () => {
        renderHook(() => useFgGroups(BASE, { enabled: false }), { wrapper: wrapper() });
        await new Promise((resolve) => setTimeout(resolve, 20));
        expect(listMock).not.toHaveBeenCalled();
    });

    it("does not retry a failure by itself and retries when asked (AC17)", async () => {
        listMock.mockRejectedValueOnce(new ApiClientError(503, "ERP tidak tersedia"));
        const { result } = renderHook(() => useFgGroups(BASE), { wrapper: wrapper() });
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

    it("keeps the previous page visible while the next one loads", async () => {
        listMock.mockResolvedValueOnce(pageOf(1));
        let params = BASE;
        const { result, rerender } = renderHook(() => useFgGroups(params), { wrapper: wrapper() });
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
        const { result, rerender } = renderHook(() => useFgGroups(params), { wrapper: wrapper() });
        await waitFor(() => expect(result.current.data?.page).toBe(1));

        listMock.mockRejectedValueOnce(new ApiClientError(503, "down"));
        await act(async () => {
            await result.current.refetch();
        });
        await waitFor(() => expect(result.current.isError).toBe(true));
        expect(result.current.data).toBeUndefined();

        listMock.mockReturnValueOnce(new Promise(() => undefined));
        params = { ...BASE, page: 2 };
        rerender();
        expect(result.current.data).toBeUndefined();
    });

    describe("out-of-range recovery (BR15, AC20)", () => {
        it("reports the last valid page and calls onOutOfRange once", async () => {
            listMock.mockResolvedValueOnce(pageOf(5, [], 30));
            const onOutOfRange = vi.fn();
            const params = { page: 5, take: 25, search: "rose" };
            const { result, rerender } = renderHook(() => useFgGroups(params, { onOutOfRange }), {
                wrapper: wrapper(),
            });
            await waitFor(() => expect(onOutOfRange).toHaveBeenCalledTimes(1));
            expect(onOutOfRange).toHaveBeenCalledWith(2);
            expect(result.current.outOfRange).toBe(2);
            rerender();
            rerender();
            expect(onOutOfRange).toHaveBeenCalledTimes(1);
        });

        it("uses page 1 when the total is zero", async () => {
            listMock.mockResolvedValueOnce(pageOf(4, [], 0));
            const onOutOfRange = vi.fn();
            renderHook(() => useFgGroups({ ...BASE, page: 4 }, { onOutOfRange }), { wrapper: wrapper() });
            await waitFor(() => expect(onOutOfRange).toHaveBeenCalledWith(1));
        });

        it("does not call onOutOfRange for a valid page or an empty page 1", async () => {
            listMock.mockResolvedValueOnce(pageOf(1, [], 0));
            const onOutOfRange = vi.fn();
            const { result } = renderHook(() => useFgGroups(BASE, { onOutOfRange }), { wrapper: wrapper() });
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
            const { result, rerender } = renderHook(() => useFgGroups(params, { onOutOfRange }), {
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

    describe("after an auth denial (L179)", () => {
        const OTHER_PAGE = { ...BASE, page: 2 };

        it.each([401, 403])("drops the cached group queries and stops the read after a %i", async (status) => {
            const client = MakeQueryClient();
            client.setQueryData(fgGroupingKeys.list(OTHER_PAGE), pageOf(2));
            listMock.mockRejectedValueOnce(new ApiClientError(status, "denied"));
            const { result, rerender } = renderHook(() => useFgGroups(BASE), { wrapper: wrapper(client) });

            await waitFor(() => expect(result.current.isError).toBe(true));
            await waitFor(() => expect(client.getQueryData(fgGroupingKeys.list(OTHER_PAGE))).toBeUndefined());
            expect(client.getQueryState(fgGroupingKeys.list(BASE))?.status).toBe("error");

            await new Promise((resolve) => setTimeout(resolve, 100));
            rerender();
            await new Promise((resolve) => setTimeout(resolve, 100));
            expect(listMock).toHaveBeenCalledTimes(1);
            expect(result.current.data).toBeUndefined();
        });

        it("keeps the other cached group queries after a plain upstream failure", async () => {
            const client = MakeQueryClient();
            client.setQueryData(fgGroupingKeys.list(OTHER_PAGE), pageOf(2));
            listMock.mockRejectedValueOnce(new ApiClientError(503, "ERP tidak tersedia"));
            const { result } = renderHook(() => useFgGroups(BASE), { wrapper: wrapper(client) });

            await waitFor(() => expect(result.current.isError).toBe(true));
            await new Promise((resolve) => setTimeout(resolve, 100));
            expect(client.getQueryData(fgGroupingKeys.list(OTHER_PAGE))).toEqual(pageOf(2));
        });
    });
});
