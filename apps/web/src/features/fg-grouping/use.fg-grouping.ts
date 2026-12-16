import { useCallback, useEffect, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useAtomValue } from "jotai";
import type { QueryFgGroupingDTO } from "@ticketing/shared/fg-grouping/fg-grouping.schema";
import { currentUserAtom } from "@/features/auth/auth.store";
import { usePermissions } from "@/features/auth/use.permissions";
import { useAuthDenialLatch } from "@/lib/auth-denial";
import { isAuthError, normalizeSearchInput, outOfRangePage } from "@/lib/list-page";
import { PERMISSIONS } from "@/shared/permissions";
import { useDebouncedUrlInput } from "@/shared/hooks";
import { fgGroupingKeys, fgGroupingQueries } from "./fg-grouping.queries";
import { hasActiveCriteria, toListParams } from "./fg-grouping.utils";

const ROUTE_ID = "/(application)/fg-grouping/" as const;
const NAV_ROUTE = "/fg-grouping/" as const;

// ── URL state ── Search, page, and page size live in the URL. The expand state of a section does not.
// Every change builds from the search the router passes (`previous`), never from the rendered one:
// a second change during a pending navigation must not lose the first (L163).
export function useFgGroupingTableState() {
    const navigate = useNavigate({ from: NAV_ROUTE });
    const search = useSearch({ from: ROUTE_ID });

    const patch = useCallback(
        (next: Partial<QueryFgGroupingDTO>, replace: boolean) =>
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

    const setPage = useCallback((page: number) => void patch({ page }, false), [patch]);
    // A page-size change is a history entry that returns to page 1.
    const setPageSize = useCallback((take: number) => void patch({ take, page: 1 }, false), [patch]);
    // Out-of-range recovery replaces the bad URL, so Back does not return to it.
    const recoverPage = useCallback((page: number) => void patch({ page }, true), [patch]);

    // Atur Ulang: clear the search, return to page 1, keep the page size.
    const resetAll = useCallback(() => {
        setSearchInput("");
        void patch({ search: undefined, page: 1 }, false);
    }, [patch, setSearchInput]);

    const { page, take } = search;
    const queryParams = useMemo(() => toListParams({ page, take, search: urlSearch }), [page, take, urlSearch]);

    return {
        searchInput,
        setSearch: setSearchInput,
        queryParams,
        hasCriteria: hasActiveCriteria(search) || searchInput !== "",
        setPage,
        setPageSize,
        recoverPage,
        resetAll,
    };
}

// ── ACCESS ── The route guard is UX only and skips an unloaded user. The page asks again
// before it requests ERP data: no permission, no request.
export type FgGroupingAccess = "pending" | "allowed" | "denied";

export function useFgGroupingAccess(): FgGroupingAccess {
    const user = useAtomValue(currentUserAtom);
    const { has } = usePermissions();
    if (!user) return "pending";
    return has(PERMISSIONS.ticketing.fgGroupingRead) ? "allowed" : "denied";
}

// ── READ (list) ── The previous page stays visible while the next one loads. An error never keeps rows:
// after a failed refresh (for example 403) `data` is undefined and the next key starts empty.
// A 401 or 403 also turns the read off and drops the other cached group queries (useAuthDenialLatch).
export function useFgGroups(
    params: QueryFgGroupingDTO,
    options: { enabled?: boolean; onOutOfRange?: (page: number) => void } = {},
) {
    const { onOutOfRange } = options;
    const { latched, latchOn } = useAuthDenialLatch(fgGroupingKeys.all);
    const enabled = (options.enabled ?? true) && !latched;
    const query = useQuery({
        ...fgGroupingQueries.list(params),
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
