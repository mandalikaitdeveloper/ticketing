/** @vitest-environment jsdom */
import type { QueryClient } from "@tanstack/react-query";
import { createStore } from "jotai";
import { describe, expect, it, vi } from "vitest";
import { ApiClientError } from "@/lib/api";
import { currentUserAtom } from "@/features/auth/auth.store";
import { makeSession } from "@/test/auth/session.fixture";
import { PERMISSIONS } from "@/shared/permissions";
import { FgGroupingPage } from "@/features/fg-grouping/components";
import { FgGroupingRouteError } from "@/features/fg-grouping/components/route-error";
import { requireFgGroupingRead } from "@/features/fg-grouping/fg-grouping.guard";
import { fgGroupingQueries } from "@/features/fg-grouping/fg-grouping.queries";
import { Route } from "@/app/(application)/fg-grouping/index";

type Options = typeof Route.options;
// The route tree types the callbacks with the full router context; the tests call them directly.
const options = Route.options as Required<Pick<Options, "beforeLoad" | "validateSearch" | "loaderDeps" | "loader">> &
    Options;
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

const DEFAULTS = { page: 1, take: 25, search: undefined };

describe("fg-grouping route guard (AC4)", () => {
    it("converts a denied user into the 403 the route error presents", () => {
        const thrown = thrownBy(() => requireFgGroupingRead(storeFor([PERMISSIONS.ticketing.warehouseRead])));
        expect(thrown).toBeInstanceOf(ApiClientError);
        expect((thrown as ApiClientError).status).toBe(403);
    });

    it("passes a user with the fg-grouping read key", () => {
        expect(() => requireFgGroupingRead(storeFor([PERMISSIONS.ticketing.fgGroupingRead]))).not.toThrow();
    });

    it("passes a wildcard super-admin and an is_system account", () => {
        expect(() => requireFgGroupingRead(storeFor(["*"]))).not.toThrow();
        expect(() => requireFgGroupingRead(storeFor([], { is_system: true }))).not.toThrow();
    });

    it("does nothing before the user loads (bootstrap race); the API 403 still decides", () => {
        expect(() => requireFgGroupingRead(createStore())).not.toThrow();
    });

    it("lets an unexpected error pass through unchanged", () => {
        const store = createStore();
        const failure = new Error("store failed");
        vi.spyOn(store, "get").mockImplementation(() => {
            throw failure;
        });
        expect(() => requireFgGroupingRead(store)).toThrow(failure);
    });

    it("throws the 403 from beforeLoad, so the loader never runs", () => {
        const query = vi.fn();
        const context = { store: storeFor([]), queryClient: { query } };
        expect(() => call(options.beforeLoad, { context })).toThrow(ApiClientError);
        expect(query).not.toHaveBeenCalled();
    });

    it("lets a permitted user through beforeLoad", () => {
        const context = { store: storeFor([PERMISSIONS.ticketing.fgGroupingRead]), queryClient: { query: vi.fn() } };
        expect(() => call(options.beforeLoad, { context })).not.toThrow();
    });
});

describe("fg-grouping route search", () => {
    it("defaults page 1 and take 25", () => {
        expect(call(options.validateSearch, {})).toEqual(DEFAULTS);
    });

    it("normalizes the search and keeps page and take from the URL (AC16)", () => {
        expect(call(options.validateSearch, { search: "  rose  ", page: "2", take: "50" })).toEqual({
            search: "rose",
            page: 2,
            take: 50,
        });
    });

    it("falls back to the default of each invalid value and never throws", () => {
        for (const search of [{ take: 101 }, { take: 0 }, { page: 0 }, { search: "x".repeat(101) }, { page: 4294969, take: 100 }]) {
            const parsed = call<Record<string, unknown>>(options.validateSearch, search);
            expect(parsed.page, JSON.stringify(search)).toBeGreaterThanOrEqual(1);
            expect(parsed.take, JSON.stringify(search)).toBeLessThanOrEqual(100);
            expect(parsed.search, JSON.stringify(search)).toBeUndefined();
        }
        expect(call(options.validateSearch, { take: 101 })).toMatchObject({ take: 25 });
    });

    it("keeps search and size when only the page is invalid", () => {
        expect(call(options.validateSearch, { page: 0, take: 50, search: "rose" })).toEqual({
            page: 1,
            take: 50,
            search: "rose",
        });
    });

    it("drops an unknown key", () => {
        const parsed = call<Record<string, unknown>>(options.validateSearch, { sortBy: "name", cursor: "x" });
        expect(parsed).toEqual(DEFAULTS);
        expect(parsed).not.toHaveProperty("sortBy");
        expect(parsed).not.toHaveProperty("cursor");
    });

    it("keys the loader by the whole search", () => {
        const search = { page: 2, take: 25, search: "rose" };
        expect(call(options.loaderDeps, { search })).toEqual({ search });
    });
});

describe("fg-grouping route loader", () => {
    it("prefetches one page through the shared query factory", async () => {
        const search = { page: 2, take: 25, search: "rose" };
        const query = vi.fn().mockResolvedValue({ items: [], total: 0, page: 2, take: 25, query: search });
        const queryClient = { query } as unknown as QueryClient;
        await call(options.loader, { context: { queryClient }, deps: { search } });
        expect(query).toHaveBeenCalledTimes(1);
        expect(query.mock.calls[0][0].queryKey).toEqual(fgGroupingQueries.list(search).queryKey);
        expect(query.mock.calls[0][0].retry).toBe(false);
    });

    it("prefetches with a static stale time so the loader never refetches a cached page (FD05)", async () => {
        const search = { page: 1, take: 25 };
        const query = vi.fn().mockResolvedValue({ items: [], total: 0, page: 1, take: 25, query: search });
        const queryClient = { query } as unknown as QueryClient;
        await call(options.loader, { context: { queryClient }, deps: { search } });
        expect(query.mock.calls[0][0].staleTime).toBe("static");
    });

    it("lets a loader failure reach the route error component", async () => {
        const failure = new ApiClientError(503, "ERP tidak tersedia");
        const queryClient = { query: vi.fn().mockRejectedValue(failure) } as unknown as QueryClient;
        await expect(
            call<Promise<unknown>>(options.loader, { context: { queryClient }, deps: { search: { page: 1, take: 25 } } }),
        ).rejects.toBe(failure);
    });
});

describe("fg-grouping route wiring", () => {
    it("uses the page, its route error, and a pending skeleton", () => {
        expect(options.component).toBe(FgGroupingPage);
        expect(options.errorComponent).toBe(FgGroupingRouteError);
        expect(options.pendingComponent).toBeTypeOf("function");
    });
});
