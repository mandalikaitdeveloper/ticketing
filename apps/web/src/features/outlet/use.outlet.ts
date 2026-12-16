import { useCallback, useEffect, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useAtomValue } from "jotai";
import type { QueryOutletListDTO } from "@ticketing/shared/outlet/outlet.schema";
import { currentUserAtom } from "@/features/auth/auth.store";
import { usePermissions } from "@/features/auth/use.permissions";
import { useAuthDenialLatch } from "@/lib/auth-denial";
import { isAuthError, normalizeSearchInput, outOfRangePage } from "@/lib/list-page";
import { PERMISSIONS } from "@/shared/permissions";
import { useDebouncedUrlInput } from "@/shared/hooks";
import type { OutletType } from "./outlet.labels";
import { outletKeys, outletQueries } from "./outlet.queries";
import { DEFAULT_SORT, hasActiveCriteria, isSortKey, nextSort, toListParams } from "./outlet.utils";

const ROUTE_ID = "/(application)/outlet/" as const;
const NAV_ROUTE = "/outlet/" as const;

// ── URL state ── Search, type, sort, page, and page size all live in the URL.
// Every change builds from the search the router passes (`previous`), never from the rendered one:
// a second change during a pending navigation must not lose the first (L163).
export function useOutletTableState() {
    const navigate = useNavigate({ from: NAV_ROUTE });
    const search = useSearch({ from: ROUTE_ID });

    const patch = useCallback(
        (next: Partial<QueryOutletListDTO>, replace: boolean) =>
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

    // A type, sort, or page-size change is a history entry that returns to page 1.
    const setType = useCallback((type: OutletType | undefined) => void patch({ type, page: 1 }, false), [patch]);
    // A header click: the next sort comes from the search the router passes (L163).
    const setSort = useCallback(
        (columnId: string) => {
            if (!isSortKey(columnId)) return;
            void navigate({
                replace: false,
                search: (previous) => ({ ...previous, ...nextSort(previous, columnId), page: 1 }),
            });
        },
        [navigate],
    );

    const setPage = useCallback((page: number) => void patch({ page }, false), [patch]);
    const setPageSize = useCallback((take: number) => void patch({ take, page: 1 }, false), [patch]);
    // Out-of-range recovery replaces the bad URL, so Back does not return to it.
    const recoverPage = useCallback((page: number) => void patch({ page }, true), [patch]);

    // Atur Ulang: clear the search, the type, and the sort, keep the page size.
    const resetAll = useCallback(() => {
        setSearchInput("");
        void patch({ search: undefined, type: undefined, ...DEFAULT_SORT, page: 1 }, false);
    }, [patch, setSearchInput]);

    const { page, take, type, sortBy, sortOrder } = search;
    const queryParams = useMemo(
        () => toListParams({ page, take, search: urlSearch, type, sortBy, sortOrder }),
        [page, take, urlSearch, type, sortBy, sortOrder],
    );

    return {
        searchInput,
        setSearch: setSearchInput,
        queryParams,
        hasCriteria: hasActiveCriteria(search) || searchInput !== "",
        setType,
        setSort,
        setPage,
        setPageSize,
        recoverPage,
        resetAll,
    };
}

// ── ACCESS ── The route guard is UX only and skips an unloaded user. The page asks again
// before it requests ERP data: no permission, no request.
export type OutletAccess = "pending" | "allowed" | "denied";

export function useOutletAccess(): OutletAccess {
    const user = useAtomValue(currentUserAtom);
    const { has } = usePermissions();
    if (!user) return "pending";
    return has(PERMISSIONS.ticketing.outletRead) ? "allowed" : "denied";
}

// ── READ (list) ── The previous page stays visible while the next one loads. An error never keeps rows:
// after a failed refresh (for example 403) `data` is undefined and the next key starts empty.
// A 401 or 403 also turns the read off and drops the other cached outlet queries (useAuthDenialLatch).
export function useOutlets(
    params: QueryOutletListDTO,
    options: { enabled?: boolean; onOutOfRange?: (page: number) => void } = {},
) {
    const { onOutOfRange } = options;
    const { latched, latchOn } = useAuthDenialLatch(outletKeys.all);
    const enabled = (options.enabled ?? true) && !latched;
    const query = useQuery({
        ...outletQueries.list(params),
        enabled,
        // A disabled read (denied or not allowed) shows no rows from an earlier key either.
        placeholderData: (previousData, previousQuery) =>
            !enabled || previousQuery?.state.status === "error" ? undefined : previousData,
    });
    latchOn(query.isError && isAuthError(query.error));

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

// ── READ (detail) ── One outlet by code. A new code never shows the previous outlet.
// A 401 or 403 turns the read off and drops the other cached outlet queries (useAuthDenialLatch).
export function useOutletDetail(code: string, options: { enabled?: boolean } = {}) {
    const { latched, latchOn } = useAuthDenialLatch(outletKeys.all);
    const query = useQuery({ ...outletQueries.detail(code), enabled: (options.enabled ?? true) && !latched });
    latchOn(query.isError && isAuthError(query.error));
    return {
        data: query.isError ? undefined : query.data,
        error: query.error,
        isError: query.isError,
        isLoading: query.isLoading,
        isFetching: query.isFetching,
        refetch: query.refetch,
    };
}
