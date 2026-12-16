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

vi.mock("@/features/finished-goods/finished-goods.service", () => ({
    list: vi.fn(),
    filterOptions: vi.fn(),
}));

import { ApiClientError } from "@/lib/api";
import { MakeQueryClient } from "@/lib/query";
import { currentUserAtom } from "@/features/auth/auth.store";
import { makeSession } from "@/test/auth/session.fixture";
import { PERMISSIONS } from "@/shared/permissions";
import * as finishedGoodsService from "@/features/finished-goods/finished-goods.service";
import { finishedGoodsKeys } from "@/features/finished-goods/finished-goods.queries";
import {
    useFinishedGoods,
    useFinishedGoodsAccess,
    useFinishedGoodsCatalog,
    useFinishedGoodsFilterOptions,
    useFinishedGoodsTableState,
} from "@/features/finished-goods/use.finished-goods";

const listMock = finishedGoodsService.list as unknown as Mock;
const optionsMock = finishedGoodsService.filterOptions as unknown as Mock;

const ROW = {
    slug: "fg-001",
    code: "FG-001",
    name: "Product Alpha",
    size: 100,
    unit: "ML",
    gender: "UNISEX",
    is_others: false,
    status: "ACTIVE",
    category: "Parfum",
};

const pageOf = (page: number, items = [ROW], total = 63, take = 25) => ({
    items,
    total,
    page,
    take,
    query: { page, take },
});

beforeEach(() => {
    routeSearch = { page: 1, take: 25 };
});

afterEach(() => {
    vi.useRealTimers();
    navigate.mockClear();
    listMock.mockReset();
    optionsMock.mockReset();
});

describe("useFinishedGoodsTableState", () => {
    it("builds the API query from the URL and leaves absent criteria out", () => {
        routeSearch = { page: 3, take: 50, search: "FG", category_slug: "edp", size: 100, status: "DISCONTINUE", gender: "WOMEN" };
        const { result } = renderHook(() => useFinishedGoodsTableState());
        expect(result.current.queryParams).toEqual({
            page: 3,
            take: 50,
            search: "FG",
            category_slug: "edp",
            size: 100,
            status: "DISCONTINUE",
            gender: "WOMEN",
        });
        expect(result.current.searchInput).toBe("FG");

        routeSearch = { page: 1, take: 25, search: undefined, status: undefined };
        const bare = renderHook(() => useFinishedGoodsTableState());
        expect(bare.result.current.queryParams).toEqual({ page: 1, take: 25 });
    });

    it("never puts a cursor in the query", () => {
        routeSearch = { page: 1, take: 25, cursor: "YWJj" };
        const { result } = renderHook(() => useFinishedGoodsTableState());
        expect(result.current.queryParams).not.toHaveProperty("cursor");
    });

    it("debounces the search 500 ms, replaces history, and returns to page 1", () => {
        vi.useFakeTimers();
        routeSearch = { page: 4, take: 50, search: "old", status: "ACTIVE" };
        const { result, rerender } = renderHook(() => useFinishedGoodsTableState());
        navigate.mockClear();

        act(() => result.current.setSearch("Alpha"));
        act(() => vi.advanceTimersByTime(499));
        expect(navigate).not.toHaveBeenCalled();
        act(() => vi.advanceTimersByTime(1));

        expect(navigate).toHaveBeenCalledTimes(1);
        expect(navigate.mock.calls[0][0].replace).toBe(true);
        expect(routeSearch).toEqual({ page: 1, take: 50, search: "Alpha", status: "ACTIVE" });
        rerender();
        expect(result.current.queryParams).toEqual({ page: 1, take: 50, search: "Alpha", status: "ACTIVE" });
    });

    it("commits the trimmed, bounded search and skips a commit that does not change it", () => {
        vi.useFakeTimers();
        const { result } = renderHook(() => useFinishedGoodsTableState());
        navigate.mockClear();

        act(() => result.current.setSearch(`  ${"x".repeat(120)}  `));
        act(() => vi.advanceTimersByTime(500));
        expect(routeSearch.search).toBe("x".repeat(100));

        navigate.mockClear();
        act(() => result.current.setSearch(`${"x".repeat(100)} `));
        act(() => vi.advanceTimersByTime(500));
        expect(navigate).not.toHaveBeenCalled();
    });

    it("applies each filter at once as a history entry, resets to page 1, and keeps the other criteria", () => {
        routeSearch = { page: 3, take: 50, search: "FG" };
        const { result } = renderHook(() => useFinishedGoodsTableState());
        navigate.mockClear();

        act(() => result.current.setCategory("edp"));
        expect(navigate.mock.calls[0][0].replace).toBe(false);
        expect(routeSearch).toEqual({ page: 1, take: 50, search: "FG", category_slug: "edp" });

        act(() => result.current.setSize(100));
        act(() => result.current.setStatus("DISCONTINUE"));
        act(() => result.current.setGender("WOMEN"));
        expect(routeSearch).toEqual({
            page: 1,
            take: 50,
            search: "FG",
            category_slug: "edp",
            size: 100,
            status: "DISCONTINUE",
            gender: "WOMEN",
        });
        expect(navigate).toHaveBeenCalledTimes(4);
    });

    it("clears one filter and returns to page 1", () => {
        routeSearch = { page: 5, take: 25, status: "ACTIVE", gender: "MEN" };
        const { result } = renderHook(() => useFinishedGoodsTableState());
        act(() => result.current.setStatus(undefined));
        expect(routeSearch).toEqual({ page: 1, take: 25, status: undefined, gender: "MEN" });
    });

    it("builds a filter change from the search the router passes, not the rendered one", () => {
        routeSearch = { page: 1, take: 25 };
        const { result } = renderHook(() => useFinishedGoodsTableState());
        act(() => result.current.setCategory("edp"));
        const reducer = navigate.mock.calls[0][0].search;
        // A pending navigation already added a gender: the reducer must keep it.
        expect(reducer({ page: 2, take: 25, gender: "MEN" })).toEqual({
            page: 1,
            take: 25,
            gender: "MEN",
            category_slug: "edp",
        });
    });

    it("changes the page as a history entry and keeps every criterion", () => {
        routeSearch = { page: 1, take: 25, search: "FG", status: "ACTIVE" };
        const { result } = renderHook(() => useFinishedGoodsTableState());
        navigate.mockClear();
        act(() => result.current.setPage(3));
        expect(navigate.mock.calls[0][0].replace).toBe(false);
        expect(routeSearch).toEqual({ page: 3, take: 25, search: "FG", status: "ACTIVE" });
    });

    it("returns to page 1 when the page size changes (AC16)", () => {
        routeSearch = { page: 3, take: 25, status: "ACTIVE" };
        const { result } = renderHook(() => useFinishedGoodsTableState());
        act(() => result.current.setPageSize(100));
        expect(routeSearch).toEqual({ page: 1, take: 100, status: "ACTIVE" });
    });

    it("clears the search and all four filters, returns to page 1, and keeps the page size", () => {
        routeSearch = {
            page: 4,
            take: 100,
            search: "FG",
            category_slug: "edp",
            size: 30,
            status: "ACTIVE",
            gender: "MEN",
        };
        const { result, rerender } = renderHook(() => useFinishedGoodsTableState());
        navigate.mockClear();

        act(() => result.current.resetAll());
        expect(navigate).toHaveBeenCalledTimes(1);
        expect(routeSearch).toEqual({
            page: 1,
            take: 100,
            search: undefined,
            category_slug: undefined,
            size: undefined,
            status: undefined,
            gender: undefined,
        });
        rerender();
        expect(result.current.searchInput).toBe("");
        expect(result.current.queryParams).toEqual({ page: 1, take: 100 });
        expect(result.current.hasCriteria).toBe(false);
    });

    it("reports active criteria from the URL or the typed input", () => {
        routeSearch = { page: 1, take: 25, gender: "MEN" };
        const { result, rerender } = renderHook(() => useFinishedGoodsTableState());
        expect(result.current.hasCriteria).toBe(true);
        act(() => result.current.setGender(undefined));
        rerender();
        expect(result.current.hasCriteria).toBe(false);
        act(() => result.current.setSearch("typing"));
        expect(result.current.hasCriteria).toBe(true);
    });

    it("recovers to a valid page by replacing the URL and keeping the criteria", () => {
        routeSearch = { page: 3, take: 25, search: "FG", status: "ACTIVE" };
        const { result } = renderHook(() => useFinishedGoodsTableState());
        navigate.mockClear();
        act(() => result.current.recoverPage(1));
        expect(navigate.mock.calls[0][0].replace).toBe(true);
        expect(routeSearch).toEqual({ page: 1, take: 25, search: "FG", status: "ACTIVE" });
    });

    it("follows the URL after browser Back and Forward", () => {
        routeSearch = { page: 2, take: 25, status: "ACTIVE" };
        const { result, rerender } = renderHook(() => useFinishedGoodsTableState());
        routeSearch = { page: 1, take: 25 };
        rerender();
        expect(result.current.queryParams).toEqual({ page: 1, take: 25 });
        routeSearch = { page: 2, take: 25, status: "ACTIVE" };
        rerender();
        expect(result.current.queryParams).toEqual({ page: 2, take: 25, status: "ACTIVE" });
    });
});

describe("useFinishedGoods", () => {
    const wrapper = (client = MakeQueryClient()) =>
        function Wrapper({ children }: { children: ReactNode }) {
            return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
        };

    it("loads one page with one exact service call", async () => {
        listMock.mockResolvedValueOnce(pageOf(1));
        const params = { page: 1, take: 25, search: "FG-001", status: "DISCONTINUE" as const };
        const { result } = renderHook(() => useFinishedGoods(params), { wrapper: wrapper() });

        await waitFor(() => expect(result.current.data).toEqual(pageOf(1)));
        expect(listMock.mock.calls).toEqual([[params]]);
        expect(result.current.outOfRange).toBeNull();
    });

    it("sends no request while disabled", async () => {
        renderHook(() => useFinishedGoods({ page: 1, take: 25 }, { enabled: false }), { wrapper: wrapper() });
        await new Promise((resolve) => setTimeout(resolve, 20));
        expect(listMock).not.toHaveBeenCalled();
    });

    it("does not retry a failure by itself and retries when asked", async () => {
        listMock.mockRejectedValueOnce(new ApiClientError(503, "ERP tidak tersedia"));
        const { result } = renderHook(() => useFinishedGoods({ page: 1, take: 25 }), { wrapper: wrapper() });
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
        const { result } = renderHook(() => useFinishedGoods({ page: 1, take: 25 }), { wrapper: wrapper() });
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
        let params = { page: 1, take: 25 };
        const { result, rerender } = renderHook(() => useFinishedGoods(params), { wrapper: wrapper() });
        await waitFor(() => expect(result.current.data?.page).toBe(1));

        let release: (value: unknown) => void = () => undefined;
        listMock.mockReturnValueOnce(new Promise((resolve) => (release = resolve)));
        params = { page: 2, take: 25 };
        rerender();
        expect(result.current.data?.page).toBe(1);
        expect(result.current.isPlaceholderData).toBe(true);
        await act(async () => release(pageOf(2)));
        await waitFor(() => expect(result.current.data?.page).toBe(2));
        expect(result.current.isPlaceholderData).toBe(false);
    });

    it("does not carry the rows of a failed query into the next key", async () => {
        listMock.mockResolvedValueOnce(pageOf(1));
        let params = { page: 1, take: 25 };
        const { result, rerender } = renderHook(() => useFinishedGoods(params), { wrapper: wrapper() });
        await waitFor(() => expect(result.current.data?.page).toBe(1));

        listMock.mockRejectedValueOnce(new ApiClientError(403, "Forbidden"));
        await act(async () => {
            await result.current.refetch();
        });
        await waitFor(() => expect(result.current.isError).toBe(true));

        listMock.mockReturnValueOnce(new Promise(() => undefined));
        params = { page: 2, take: 25 };
        rerender();
        expect(result.current.data).toBeUndefined();
    });

    describe("out-of-range recovery", () => {
        it("reports the last valid page and calls onOutOfRange once (AC19)", async () => {
            listMock.mockResolvedValueOnce(pageOf(3, [], 20));
            const onOutOfRange = vi.fn();
            const params = { page: 3, take: 25, status: "ACTIVE" as const };
            const { result, rerender } = renderHook(() => useFinishedGoods(params, { onOutOfRange }), {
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
            renderHook(() => useFinishedGoods({ page: 4, take: 25 }, { onOutOfRange }), { wrapper: wrapper() });
            await waitFor(() => expect(onOutOfRange).toHaveBeenCalledWith(1));
        });

        it("does not call onOutOfRange for a valid page or an empty page 1", async () => {
            listMock.mockResolvedValueOnce(pageOf(1, [], 0));
            const onOutOfRange = vi.fn();
            const { result } = renderHook(() => useFinishedGoods({ page: 1, take: 25 }, { onOutOfRange }), {
                wrapper: wrapper(),
            });
            await waitFor(() => expect(result.current.data?.total).toBe(0));
            expect(onOutOfRange).not.toHaveBeenCalled();
            expect(result.current.outOfRange).toBeNull();
        });

        it("ignores a stale out-of-range response that arrives after the URL moved on", async () => {
            let releaseStale: (value: unknown) => void = () => undefined;
            listMock.mockReturnValueOnce(new Promise((resolve) => (releaseStale = resolve)));
            listMock.mockResolvedValueOnce(pageOf(1));
            const onOutOfRange = vi.fn();
            let params = { page: 3, take: 25 };
            const { result, rerender } = renderHook(() => useFinishedGoods(params, { onOutOfRange }), {
                wrapper: wrapper(),
            });

            params = { page: 1, take: 25 };
            rerender();
            await waitFor(() => expect(result.current.data?.page).toBe(1));

            await act(async () => releaseStale(pageOf(3, [], 20)));
            expect(onOutOfRange).not.toHaveBeenCalled();
            expect(result.current.data?.page).toBe(1);
        });

        it("does not loop when the recovered page fails", async () => {
            listMock.mockResolvedValueOnce(pageOf(3, [], 20));
            const onOutOfRange = vi.fn();
            let params = { page: 3, take: 25 };
            const { rerender } = renderHook(() => useFinishedGoods(params, { onOutOfRange }), { wrapper: wrapper() });
            await waitFor(() => expect(onOutOfRange).toHaveBeenCalledTimes(1));

            listMock.mockRejectedValueOnce(new ApiClientError(503, "down"));
            params = { page: 1, take: 25 };
            rerender();
            await new Promise((resolve) => setTimeout(resolve, 50));
            expect(onOutOfRange).toHaveBeenCalledTimes(1);
            expect(listMock).toHaveBeenCalledTimes(2);
        });
    });

    it("keeps cached options after a plain upstream failure of the list", async () => {
        const client = MakeQueryClient();
        client.setQueryData(finishedGoodsKeys.filterOptions(), { categories: [], sizes: [30] });
        listMock.mockRejectedValueOnce(new ApiClientError(503, "down"));
        const { result } = renderHook(() => useFinishedGoods({ page: 1, take: 25 }), { wrapper: wrapper(client) });
        await waitFor(() => expect(result.current.isError).toBe(true));
        expect(client.getQueryData(finishedGoodsKeys.filterOptions())).toBeDefined();
    });
});

describe("useFinishedGoodsFilterOptions", () => {
    const wrapper = (client = MakeQueryClient()) =>
        function Wrapper({ children }: { children: ReactNode }) {
            return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
        };
    const OPTIONS = { categories: [{ slug: "edp", name: "Eau de Parfum" }], sizes: [30, 100] };

    it("loads the options once, without touching the list", async () => {
        optionsMock.mockResolvedValueOnce(OPTIONS);
        const { result } = renderHook(() => useFinishedGoodsFilterOptions(), { wrapper: wrapper() });
        await waitFor(() => expect(result.current.data).toEqual(OPTIONS));
        expect(optionsMock).toHaveBeenCalledTimes(1);
        expect(listMock).not.toHaveBeenCalled();
    });

    it("sends no request while disabled", async () => {
        renderHook(() => useFinishedGoodsFilterOptions({ enabled: false }), { wrapper: wrapper() });
        await new Promise((resolve) => setTimeout(resolve, 20));
        expect(optionsMock).not.toHaveBeenCalled();
    });

    it("fails alone, does not retry by itself, and retries only the options on request", async () => {
        optionsMock.mockRejectedValueOnce(new ApiClientError(502, "ERP"));
        const { result } = renderHook(() => useFinishedGoodsFilterOptions(), { wrapper: wrapper() });
        await waitFor(() => expect(result.current.isError).toBe(true));
        await new Promise((resolve) => setTimeout(resolve, 1200));
        expect(optionsMock).toHaveBeenCalledTimes(1);

        optionsMock.mockResolvedValueOnce(OPTIONS);
        await act(async () => {
            await result.current.refetch();
        });
        await waitFor(() => expect(result.current.data).toEqual(OPTIONS));
        expect(listMock).not.toHaveBeenCalled();
    });

    it("exposes no options after a refresh fails with 403", async () => {
        optionsMock.mockResolvedValueOnce(OPTIONS);
        const { result } = renderHook(() => useFinishedGoodsFilterOptions(), { wrapper: wrapper() });
        await waitFor(() => expect(result.current.data).toEqual(OPTIONS));

        optionsMock.mockRejectedValueOnce(new ApiClientError(403, "Forbidden"));
        await act(async () => {
            await result.current.refetch();
        });
        await waitFor(() => expect(result.current.isError).toBe(true));
        expect(result.current.data).toBeUndefined();
    });
});

describe("catalog reads after an auth denial", () => {
    const wrapper = (client = MakeQueryClient()) =>
        function Wrapper({ children }: { children: ReactNode }) {
            return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
        };
    const OPTIONS = { categories: [], sizes: [30] };

    it.each([401, 403])(
        "does not fetch the list again when the options answer %i, and drops the cached catalog",
        async (status) => {
            const client = MakeQueryClient();
            listMock.mockResolvedValue(pageOf(1));
            optionsMock.mockRejectedValueOnce(new ApiClientError(status, "denied"));
            const { result, rerender } = renderHook(
                () => useFinishedGoodsCatalog({ page: 1, take: 25 }, { allowed: true }),
                { wrapper: wrapper(client) },
            );
            await waitFor(() => expect(result.current.denied).toBe(true));
            await waitFor(() =>
                expect(client.getQueryData(finishedGoodsKeys.list({ page: 1, take: 25 }))).toBeUndefined(),
            );
            // A later render rebuilds the removed list query. It must not start a request (it did before the fix).
            await new Promise((resolve) => setTimeout(resolve, 100));
            rerender();
            await new Promise((resolve) => setTimeout(resolve, 300));
            expect(listMock).toHaveBeenCalledTimes(1);
            expect(optionsMock).toHaveBeenCalledTimes(1);
            expect(result.current.list.data).toBeUndefined();
        },
    );

    it.each([401, 403])("does not fetch the options again when the list answers %i", async (status) => {
        const client = MakeQueryClient();
        client.setQueryData(finishedGoodsKeys.filterOptions(), OPTIONS);
        listMock.mockRejectedValueOnce(new ApiClientError(status, "denied"));
        const { result, rerender } = renderHook(
            () => useFinishedGoodsCatalog({ page: 1, take: 25 }, { allowed: true }),
            { wrapper: wrapper(client) },
        );
        await waitFor(() => expect(result.current.denied).toBe(true));
        await waitFor(() => expect(client.getQueryData(finishedGoodsKeys.filterOptions())).toBeUndefined());
        await new Promise((resolve) => setTimeout(resolve, 100));
        rerender();
        await new Promise((resolve) => setTimeout(resolve, 300));
        expect(listMock).toHaveBeenCalledTimes(1);
        expect(optionsMock).not.toHaveBeenCalled();
    });

    it("keeps both reads independent and cached after a plain upstream failure", async () => {
        const client = MakeQueryClient();
        listMock.mockResolvedValueOnce(pageOf(1));
        optionsMock.mockRejectedValueOnce(new ApiClientError(502, "ERP"));
        const { result } = renderHook(() => useFinishedGoodsCatalog({ page: 1, take: 25 }, { allowed: true }), {
            wrapper: wrapper(client),
        });
        await waitFor(() => expect(result.current.options.isError).toBe(true));
        await waitFor(() => expect(result.current.list.data?.page).toBe(1));
        expect(result.current.denied).toBe(false);

        optionsMock.mockResolvedValueOnce(OPTIONS);
        await act(async () => {
            await result.current.options.refetch();
        });
        await waitFor(() => expect(result.current.options.data).toEqual(OPTIONS));
        expect(listMock).toHaveBeenCalledTimes(1);
    });

    it("sends no request while not allowed", async () => {
        renderHook(() => useFinishedGoodsCatalog({ page: 1, take: 25 }, { allowed: false }), {
            wrapper: wrapper(),
        });
        await new Promise((resolve) => setTimeout(resolve, 50));
        expect(listMock).not.toHaveBeenCalled();
        expect(optionsMock).not.toHaveBeenCalled();
    });
});

describe("useFinishedGoodsAccess", () => {
    const accessFor = (permissions: string[] | null, overrides: Parameters<typeof makeSession>[0] = {}) => {
        const store = createStore();
        if (permissions) store.set(currentUserAtom, makeSession({ permissions, ...overrides }));
        const wrapper = ({ children }: { children: ReactNode }) => <Provider store={store}>{children}</Provider>;
        return renderHook(() => useFinishedGoodsAccess(), { wrapper }).result.current;
    };

    it("is pending until the user loads", () => {
        expect(accessFor(null)).toBe("pending");
    });

    it("allows the read key, a wildcard, and a system account", () => {
        expect(accessFor([PERMISSIONS.ticketing.finishedGoodsRead])).toBe("allowed");
        expect(accessFor(["*"])).toBe("allowed");
        expect(accessFor([], { is_system: true })).toBe("allowed");
    });

    it("denies a user without the read key", () => {
        expect(accessFor([PERMISSIONS.ticketing.activityLogRead])).toBe("denied");
        expect(accessFor([])).toBe("denied");
    });
});
