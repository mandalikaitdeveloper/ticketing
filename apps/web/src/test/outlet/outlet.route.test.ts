/** @vitest-environment jsdom */
import type { QueryClient } from "@tanstack/react-query";
import { createStore } from "jotai";
import { describe, expect, it, vi } from "vitest";
import { ApiClientError } from "@/lib/api";
import { currentUserAtom } from "@/features/auth/auth.store";
import { makeSession } from "@/test/auth/session.fixture";
import { PERMISSIONS } from "@/shared/permissions";
import { OutletDetailPage } from "@/features/outlet/components/detail";
import { OutletListPage } from "@/features/outlet/components";
import { OutletDetailRouteError, OutletListRouteError } from "@/features/outlet/components/route-error";
import { requireOutletRead } from "@/features/outlet/outlet.guard";
import { outletQueries } from "@/features/outlet/outlet.queries";
import { Route as ListRoute } from "@/app/(application)/outlet/index";
import { Route as DetailRoute } from "@/app/(application)/outlet/$code/index";

type ListOptions = typeof ListRoute.options;
type DetailOptions = typeof DetailRoute.options;
// The route tree types the callbacks with the full router context; the tests call them directly.
const listOptions = ListRoute.options as Required<
    Pick<ListOptions, "beforeLoad" | "validateSearch" | "loaderDeps" | "loader">
> &
    ListOptions;
const detailOptions = DetailRoute.options as Required<Pick<DetailOptions, "beforeLoad" | "loader">> & DetailOptions;
const call = <T,>(fn: unknown, arg: unknown): T => (fn as (value: unknown) => T)(arg);

const storeFor = (permissions: string[], overrides: Parameters<typeof makeSession>[0] = {}) => {
    const store = createStore();
    store.set(currentUserAtom, makeSession({ permissions, ...overrides }));
    return store;
};

const thrownBy = (fn: () => unknown): unknown => {
    try {
        fn();
    } catch (error) {
        return error;
    }
    return undefined;
};

const LIST_DEFAULTS = { page: 1, take: 25, search: undefined, sortBy: "updated_at", sortOrder: "desc" };

describe("outlet route guard", () => {
    it("converts a denied user into the 403 the route error presents (AC5)", () => {
        const thrown = thrownBy(() => requireOutletRead(storeFor([PERMISSIONS.ticketing.warehouseRead])));
        expect(thrown).toBeInstanceOf(ApiClientError);
        expect((thrown as ApiClientError).status).toBe(403);
    });

    it("passes a user with the outlet read key", () => {
        expect(() => requireOutletRead(storeFor([PERMISSIONS.ticketing.outletRead]))).not.toThrow();
    });

    it("passes a wildcard super-admin and an is_system account", () => {
        expect(() => requireOutletRead(storeFor(["*"]))).not.toThrow();
        expect(() => requireOutletRead(storeFor([], { is_system: true }))).not.toThrow();
    });

    it("does nothing before the user loads (bootstrap race); the API 403 still decides", () => {
        expect(() => requireOutletRead(createStore())).not.toThrow();
    });

    it("lets an unexpected error pass through unchanged", () => {
        const store = createStore();
        const failure = new Error("store failed");
        vi.spyOn(store, "get").mockImplementation(() => {
            throw failure;
        });
        expect(() => requireOutletRead(store)).toThrow(failure);
    });

    it("throws the 403 from the list beforeLoad, so the loader never runs", () => {
        const query = vi.fn();
        const context = { store: storeFor([]), queryClient: { query } };
        expect(() => call(listOptions.beforeLoad, { context })).toThrow(ApiClientError);
        expect(query).not.toHaveBeenCalled();
    });

    it("throws the 403 from the detail beforeLoad, so the loader never runs", () => {
        const query = vi.fn();
        const context = { store: storeFor([]), queryClient: { query } };
        expect(() => call(detailOptions.beforeLoad, { context })).toThrow(ApiClientError);
        expect(query).not.toHaveBeenCalled();
    });

    it("lets a permitted user through both beforeLoad guards", () => {
        const context = { store: storeFor([PERMISSIONS.ticketing.outletRead]), queryClient: { query: vi.fn() } };
        expect(() => call(listOptions.beforeLoad, { context })).not.toThrow();
        expect(() => call(detailOptions.beforeLoad, { context })).not.toThrow();
    });
});

describe("outlet list route search", () => {
    it("defaults page 1, take 25, and the updated_at desc sort", () => {
        expect(call(listOptions.validateSearch, {})).toEqual(LIST_DEFAULTS);
    });

    it("normalizes the search and keeps the criteria from the URL", () => {
        expect(
            call(listOptions.validateSearch, {
                search: "  mall  ",
                type: "POPUP",
                sortBy: "code",
                sortOrder: "asc",
                page: "3",
                take: "100",
            }),
        ).toEqual({ search: "mall", type: "POPUP", sortBy: "code", sortOrder: "asc", page: 3, take: 100 });
    });

    it("falls back to the default of each invalid value and never throws", () => {
        for (const search of [
            { take: 501 },
            { take: 0 },
            { page: 0 },
            { type: "WHOLESALE" },
            { sortBy: "created_at" },
            { sortOrder: "up" },
            { search: "x".repeat(101) },
            { page: 4294969, take: 500 },
        ]) {
            const parsed = call<Record<string, unknown>>(listOptions.validateSearch, search);
            expect(parsed.page, JSON.stringify(search)).toBeGreaterThanOrEqual(1);
            expect(parsed.take, JSON.stringify(search)).toBeLessThanOrEqual(500);
            expect(parsed.type, JSON.stringify(search)).toBeUndefined();
            expect(parsed.sortBy, JSON.stringify(search)).toBe("updated_at");
        }
        expect(call(listOptions.validateSearch, { take: 501 })).toMatchObject({ take: 25 });
    });

    it("falls back to updated_at when sortBy is created_at (D1)", () => {
        expect(call(listOptions.validateSearch, { sortBy: "created_at", sortOrder: "asc" })).toEqual({
            ...LIST_DEFAULTS,
            sortOrder: "asc",
        });
    });

    it("keeps the other criteria when only the page is invalid (AC21)", () => {
        expect(call(listOptions.validateSearch, { page: 0, type: "POPUP", sortBy: "name", sortOrder: "asc" })).toEqual({
            ...LIST_DEFAULTS,
            type: "POPUP",
            sortBy: "name",
            sortOrder: "asc",
        });
    });

    it("drops trash, updated_since, and any unknown key", () => {
        const parsed = call<Record<string, unknown>>(listOptions.validateSearch, {
            trash: "true",
            updated_since: "2026-01-01",
        });
        expect(parsed).toEqual(LIST_DEFAULTS);
        expect(parsed).not.toHaveProperty("trash");
        expect(parsed).not.toHaveProperty("updated_since");
    });

    it("keys the loader by the whole search, so a criterion change loads page 1 of the new key (AC15)", () => {
        const search = { page: 1, take: 25, search: "mall", type: "POPUP", sortBy: "code", sortOrder: "asc" };
        expect(call(listOptions.loaderDeps, { search })).toEqual({ search });
    });
});

describe("outlet list route loader", () => {
    it("prefetches one list page through the shared query factory", async () => {
        const search = {
            page: 2,
            take: 25,
            search: "mall",
            type: "POPUP" as const,
            sortBy: "code" as const,
            sortOrder: "asc" as const,
        };
        const query = vi.fn().mockResolvedValue({ items: [], total: 0, page: 2, take: 25, query: search });
        const queryClient = { query } as unknown as QueryClient;
        await call(listOptions.loader, { context: { queryClient }, deps: { search } });
        expect(query).toHaveBeenCalledTimes(1);
        expect(query.mock.calls[0][0].queryKey).toEqual(outletQueries.list(search).queryKey);
        expect(query.mock.calls[0][0].retry).toBe(false);
        expect(query.mock.calls[0][0].staleTime).toBe("static");
    });

    it("lets a loader failure reach the route error component", async () => {
        const failure = new ApiClientError(503, "ERP tidak tersedia");
        const queryClient = { query: vi.fn().mockRejectedValue(failure) } as unknown as QueryClient;
        await expect(
            call<Promise<unknown>>(listOptions.loader, {
                context: { queryClient },
                deps: { search: { page: 1, take: 25, sortBy: "updated_at", sortOrder: "desc" } },
            }),
        ).rejects.toBe(failure);
    });
});

describe("outlet detail route loader", () => {
    it("prefetches the detail of the code through the shared query factory", async () => {
        const query = vi.fn().mockResolvedValue({ code: "OUT-001" });
        const queryClient = { query } as unknown as QueryClient;
        await call(detailOptions.loader, { context: { queryClient }, params: { code: "OUT-001" } });
        expect(query).toHaveBeenCalledTimes(1);
        expect(query.mock.calls[0][0].queryKey).toEqual(outletQueries.detail("OUT-001").queryKey);
        expect(query.mock.calls[0][0].retry).toBe(false);
        expect(query.mock.calls[0][0].staleTime).toBe("static");
    });

    it("lets a 404 reach the route error component (AC22)", async () => {
        const failure = new ApiClientError(404, "Outlet tidak ditemukan");
        const queryClient = { query: vi.fn().mockRejectedValue(failure) } as unknown as QueryClient;
        await expect(
            call<Promise<unknown>>(detailOptions.loader, { context: { queryClient }, params: { code: "HILANG" } }),
        ).rejects.toBe(failure);
    });
});

describe("outlet route wiring", () => {
    it("uses the list page, its route error, and a pending skeleton", () => {
        expect(listOptions.component).toBe(OutletListPage);
        expect(listOptions.errorComponent).toBe(OutletListRouteError);
        expect(listOptions.pendingComponent).toBeTypeOf("function");
    });

    it("uses the detail page, its route error, and a pending skeleton", () => {
        expect(detailOptions.component).toBe(OutletDetailPage);
        expect(detailOptions.errorComponent).toBe(OutletDetailRouteError);
        expect(detailOptions.pendingComponent).toBeTypeOf("function");
    });
});
