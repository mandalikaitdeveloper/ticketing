import { useCallback, useEffect, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useAtomValue } from "jotai";
import type { QueryFinishedGoodsListDTO } from "@ticketing/shared/finished-goods/finished-goods.schema";
import { currentUserAtom } from "@/features/auth/auth.store";
import { usePermissions } from "@/features/auth/use.permissions";
import { PERMISSIONS } from "@/shared/permissions";
import { useDebouncedUrlInput } from "@/shared/hooks";
import { finishedGoodsKeys, finishedGoodsQueries } from "./finished-goods.queries";
import { useAuthDenialLatch } from "@/lib/auth-denial";
import { isAuthError, normalizeSearchInput, outOfRangePage } from "@/lib/list-page";
import { hasActiveCriteria, toListParams } from "./finished-goods.utils";

const ROUTE_ID = "/(application)/finished-goods/" as const;
const NAV_ROUTE = "/finished-goods/" as const;

type Filters = Pick<QueryFinishedGoodsListDTO, "category_slug" | "size" | "status" | "gender">;

// ── URL state ── Search, four filters, page, and page size all live in the URL.
// Every change builds from the search the router passes (`previous`), never from the rendered one:
// a second change during a pending navigation must not lose the first (L163).
export function useFinishedGoodsTableState() {
    const navigate = useNavigate({ from: NAV_ROUTE });
    const search = useSearch({ from: ROUTE_ID });

    const patch = useCallback(
        (next: Partial<QueryFinishedGoodsListDTO>, replace: boolean) =>
            navigate({ replace, search: (previous) => ({ ...previous, ...next }) }),
        [navigate],
    );

    const urlSearch = search.search;
    const commitSearch = useCallback(
        (value: string) => {
            const normalized = normalizeSearchInput(value);
            // Typing a space after the last word does not change the query.
            if (normalized === urlSearch) return;
            void patch({ search: normalized, page: 1 }, true);
        },
        [patch, urlSearch],
    );
    const { value: searchInput, setValue: setSearchInput } = useDebouncedUrlInput(urlSearch ?? "", commitSearch);

    // A filter or page-size change is a history entry that returns to page 1.
    const setFilter = useCallback((next: Partial<Filters>) => void patch({ ...next, page: 1 }, false), [patch]);
    const setCategory = useCallback((slug: string | undefined) => setFilter({ category_slug: slug }), [setFilter]);
    const setSize = useCallback((size: number | undefined) => setFilter({ size }), [setFilter]);
    const setStatus = useCallback((status: Filters["status"]) => setFilter({ status }), [setFilter]);
    const setGender = useCallback((gender: Filters["gender"]) => setFilter({ gender }), [setFilter]);

    const setPage = useCallback((page: number) => void patch({ page }, false), [patch]);
    const setPageSize = useCallback((take: number) => void patch({ take, page: 1 }, false), [patch]);
    // Out-of-range recovery replaces the bad URL, so Back does not return to it.
    const recoverPage = useCallback((page: number) => void patch({ page }, true), [patch]);

    // Atur Ulang: clear the search and all four filters, keep the page size.
    const resetAll = useCallback(() => {
        setSearchInput("");
        void patch(
            {
                search: undefined,
                category_slug: undefined,
                size: undefined,
                status: undefined,
                gender: undefined,
                page: 1,
            },
            false,
        );
    }, [patch, setSearchInput]);

    const { page, take, category_slug, size, status, gender } = search;
    const queryParams = useMemo(
        () => toListParams({ page, take, search: urlSearch, category_slug, size, status, gender }),
        [page, take, urlSearch, category_slug, size, status, gender],
    );

    return {
        searchInput,
        setSearch: setSearchInput,
        queryParams,
        hasCriteria: hasActiveCriteria(search) || searchInput !== "",
        setCategory,
        setSize,
        setStatus,
        setGender,
        setPage,
        setPageSize,
        recoverPage,
        resetAll,
    };
}

// ── ACCESS ── The route guard is UX only and skips an unloaded user. The page asks again
// before it requests the catalog or the options: no permission, no request.
export type FinishedGoodsAccess = "pending" | "allowed" | "denied";

export function useFinishedGoodsAccess(): FinishedGoodsAccess {
    const user = useAtomValue(currentUserAtom);
    const { has } = usePermissions();
    if (!user) return "pending";
    return has(PERMISSIONS.ticketing.finishedGoodsRead) ? "allowed" : "denied";
}

// ── READ ── The previous page stays visible while the next one loads. An error never keeps rows:
// after a failed refresh (for example 403) `data` is undefined and the next key starts empty.
export function useFinishedGoods(
    params: QueryFinishedGoodsListDTO,
    options: { enabled?: boolean; onOutOfRange?: (page: number) => void } = {},
) {
    const { enabled = true, onOutOfRange } = options;
    const query = useQuery({
        ...finishedGoodsQueries.list(params),
        enabled,
        // A disabled read (denied or not allowed) shows no rows from an earlier key either.
        placeholderData: (previousData, previousQuery) =>
            !enabled || previousQuery?.state.status === "error" ? undefined : previousData,
    });

    const data = query.isError ? undefined : query.data;
    const outOfRange = data ? outOfRangePage(data) : null;
    // Only a response of the current key may move the URL. The previous page shown as placeholder
    // and a late response of an older URL never do.
    const recoverTo = query.isPlaceholderData ? null : outOfRange;
    useEffect(() => {
        if (recoverTo !== null) onOutOfRange?.(recoverTo);
    }, [recoverTo, onOutOfRange]);

    return {
        data,
        error: query.error,
        isError: query.isError,
        isLoading: query.isLoading,
        isFetching: query.isFetching,
        isPlaceholderData: query.isPlaceholderData,
        outOfRange,
        refetch: query.refetch,
    };
}

// ── READ (options) ── Independent of the list: its failure and its retry never touch the products.
export function useFinishedGoodsFilterOptions(options: { enabled?: boolean } = {}) {
    const query = useQuery({ ...finishedGoodsQueries.filterOptions(), enabled: options.enabled ?? true });
    return {
        data: query.isError ? undefined : query.data,
        error: query.error,
        isError: query.isError,
        isLoading: query.isLoading,
        isFetching: query.isFetching,
        refetch: query.refetch,
    };
}

// ── READ (page) ── The list and the options share one denial state. A 401 or 403 from either read
// latches it (useAuthDenialLatch): both reads turn off first, then the other cached catalog
// queries are removed. Other errors stay independent: each read keeps its own Coba Lagi.
export function useFinishedGoodsCatalog(
    params: QueryFinishedGoodsListDTO,
    options: { allowed: boolean; onOutOfRange?: (page: number) => void },
) {
    const { allowed, onOutOfRange } = options;
    const { latched, latchOn } = useAuthDenialLatch(finishedGoodsKeys.all);
    const enabled = allowed && !latched;
    const list = useFinishedGoods(params, { enabled, onOutOfRange: allowed ? onOutOfRange : undefined });
    const filterOptions = useFinishedGoodsFilterOptions({ enabled });
    const authError =
        (list.isError && isAuthError(list.error)) || (filterOptions.isError && isAuthError(filterOptions.error));
    latchOn(authError);

    return { list, options: filterOptions, denied: latched || authError };
}
