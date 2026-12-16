/** @vitest-environment jsdom */
import { QueryClient } from "@tanstack/react-query";
import { isRedirect } from "@tanstack/react-router";
import { createStore } from "jotai";
import { describe, expect, it, vi } from "vitest";
import { ApiClientError } from "@/lib/api";
import { currentUserAtom } from "@/features/auth/auth.store";
import { makeSession } from "@/test/auth/session.fixture";
import { PERMISSIONS } from "@/shared/permissions";
import { FinishedGoodsRouteError } from "@/features/finished-goods/components/route-error";
import { FinishedGoodsPage } from "@/features/finished-goods/components";
import { finishedGoodsQueries } from "@/features/finished-goods/finished-goods.queries";
import { requireFinishedGoodsRead } from "@/features/finished-goods/finished-goods.guard";
import { isInvalidSearch } from "@/features/finished-goods/finished-goods.utils";
import { Route } from "@/app/(application)/finished-goods/index";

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

const LIST_DEFAULTS = { page: 1, take: 25, search: undefined };

describe("finished goods route guard", () => {
    it("converts a denied user into the 403 the route error presents", () => {
        const thrown = thrownBy(() => requireFinishedGoodsRead(storeFor([PERMISSIONS.ticketing.activityLogRead])));
        expect(thrown).toBeInstanceOf(ApiClientError);
        expect((thrown as ApiClientError).status).toBe(403);
    });

    it("throws the same 403 from the route beforeLoad, so the loader never runs", () => {
        const query = vi.fn();
        const context = { store: storeFor([]), queryClient: { query } };
        expect(() => call(options.beforeLoad, { context, location: { search: {} } })).toThrow(ApiClientError);
        expect(query).not.toHaveBeenCalled();
    });

    it("checks the permission before it redirects a legacy cursor URL", () => {
        const context = { store: storeFor([]), queryClient: { query: vi.fn() } };
        const thrown = thrownBy(() => call(options.beforeLoad, { context, location: { search: { cursor: "YWJj" } } }));
        expect(thrown).toBeInstanceOf(ApiClientError);
        expect(isRedirect(thrown)).toBe(false);
    });

    it("passes a user with the finished goods read key", () => {
        expect(() => requireFinishedGoodsRead(storeFor([PERMISSIONS.ticketing.finishedGoodsRead]))).not.toThrow();
    });

    it("passes a wildcard super-admin and an is_system account", () => {
        expect(() => requireFinishedGoodsRead(storeFor(["*"]))).not.toThrow();
        expect(() => requireFinishedGoodsRead(storeFor([], { is_system: true }))).not.toThrow();
    });

    it("does nothing before the user loads (bootstrap race); the API 403 still decides", () => {
        expect(() => requireFinishedGoodsRead(createStore())).not.toThrow();
    });

    it("lets an unexpected error pass through unchanged", () => {
        const store = createStore();
        const failure = new Error("store failed");
        vi.spyOn(store, "get").mockImplementation(() => {
            throw failure;
        });
        expect(() => requireFinishedGoodsRead(store)).toThrow(failure);
    });
});

describe("finished goods route legacy cursor redirect", () => {
    const allowed = { store: storeFor([PERMISSIONS.ticketing.finishedGoodsRead]), queryClient: { query: vi.fn() } };

    it("replaces the URL at page 1 and keeps the valid state of an old bookmark", () => {
        const thrown = thrownBy(() =>
            call(options.beforeLoad, {
                context: allowed,
                location: { search: { cursor: "YWJj", search: "FG", status: "ACTIVE", take: 50, page: 4 } },
            }),
        );
        expect(isRedirect(thrown)).toBe(true);
        const redirectOptions = (thrown as { options: Record<string, unknown> }).options;
        expect(redirectOptions.replace).toBe(true);
        expect(redirectOptions.to).toBe("/finished-goods");
        expect(redirectOptions.search).toEqual({ page: 1, search: "FG", status: "ACTIVE", take: 50 });
        expect(JSON.stringify(redirectOptions.search)).not.toContain("cursor");
    });

    it("redirects even when the cursor is malformed, with no catalog request", () => {
        const query = vi.fn();
        const thrown = thrownBy(() =>
            call(options.beforeLoad, {
                context: { store: allowed.store, queryClient: { query } },
                location: { search: { cursor: "!!", search: "FG" } },
            }),
        );
        expect(isRedirect(thrown)).toBe(true);
        expect(query).not.toHaveBeenCalled();
    });

    it("does not redirect a URL without a cursor", () => {
        expect(() => call(options.beforeLoad, { context: allowed, location: { search: { search: "FG" } } })).not.toThrow();
    });
});

describe("finished goods route search", () => {
    it("normalizes the search and defaults page to 1 and take to 25", () => {
        expect(call(options.validateSearch, { search: "  FG-001  " })).toEqual({ page: 1, take: 25, search: "FG-001" });
        expect(call(options.validateSearch, {})).toEqual(LIST_DEFAULTS);
    });

    it("keeps the page, take, and four filters from the URL", () => {
        expect(
            call(options.validateSearch, {
                page: "3",
                take: "100",
                category_slug: "edp",
                size: "100",
                status: "DISCONTINUE",
                gender: "WOMEN",
            }),
        ).toMatchObject({ page: 3, take: 100, category_slug: "edp", size: 100, status: "DISCONTINUE", gender: "WOMEN" });
    });

    it("strips a legacy cursor so the search never fails and never reaches the query", () => {
        const parsed = call<Record<string, unknown>>(options.validateSearch, { cursor: "!!", search: "FG" });
        expect(parsed).not.toHaveProperty("cursor");
        expect(parsed).toMatchObject({ page: 1, take: 25, search: "FG" });
    });

    it("rejects invalid values with an error the recovery view understands", () => {
        for (const search of [{ take: 501 }, { take: 0 }, { page: 0 }, { status: "DELETED" }, { gender: "OTHER" }, { size: 0 }]) {
            const thrown = thrownBy(() => call(options.validateSearch, search));
            expect(thrown, JSON.stringify(search)).toBeDefined();
            expect(isInvalidSearch(thrown), JSON.stringify(search)).toBe(true);
        }
    });

    it("rejects a page whose row offset exceeds int32 with the recovery error", () => {
        const thrown = thrownBy(() => call(options.validateSearch, { page: 4294969, take: 500 }));
        expect(thrown).toBeDefined();
        expect(isInvalidSearch(thrown)).toBe(true);
    });

    it("rejects a search longer than 100 characters", () => {
        expect(() => call(options.validateSearch, { search: "x".repeat(101) })).toThrow();
    });

    it("keys the loader by the whole search", () => {
        const search = { page: 2, take: 25, search: "FG", status: "ACTIVE" };
        expect(call(options.loaderDeps, { search })).toEqual({ search });
    });
});

describe("finished goods route loader", () => {
    it("prefetches one list page through the shared query factory and never the filter options", async () => {
        const search = { page: 2, take: 25, search: "FG", gender: "MEN" as const };
        const query = vi.fn().mockResolvedValue({ items: [], total: 0, page: 2, take: 25, query: search });
        const queryClient = { query } as unknown as QueryClient;
        await call(options.loader, { context: { queryClient }, deps: { search } });
        expect(query).toHaveBeenCalledTimes(1);
        expect(query.mock.calls[0][0].queryKey).toEqual(finishedGoodsQueries.list(search).queryKey);
        expect(query.mock.calls[0][0].retry).toBe(false);
    });

    it("lets a loader failure reach the route error component", async () => {
        const failure = new ApiClientError(503, "ERP tidak tersedia");
        const queryClient = { query: vi.fn().mockRejectedValue(failure) } as unknown as QueryClient;
        await expect(
            call<Promise<unknown>>(options.loader, { context: { queryClient }, deps: { search: { page: 1, take: 25 } } }),
        ).rejects.toBe(failure);
    });
});

describe("finished goods route wiring", () => {
    it("uses the feature page and the route error", () => {
        expect(options.component).toBe(FinishedGoodsPage);
        expect(options.errorComponent).toBe(FinishedGoodsRouteError);
        expect(options.pendingComponent).toBeTypeOf("function");
    });
});
