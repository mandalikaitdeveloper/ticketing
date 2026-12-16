import { queryOptions } from "@tanstack/react-query";
import type { QueryFgGroupingDTO } from "@ticketing/shared/fg-grouping/fg-grouping.schema";
import * as fgGroupingService from "./fg-grouping.service";

// Default page size (docs/modules/fg-grouping/ui.md → List loading mode).
export const FG_GROUPING_PAGE_SIZE = 25;

export const FG_GROUPING_STALE_MS = 30_000;

export const fgGroupingKeys = {
    all: ["fg-grouping"] as const,
    list: (query: QueryFgGroupingDTO) => [...fgGroupingKeys.all, "list", query] as const,
};

export const fgGroupingQueries = {
    list: (query: QueryFgGroupingDTO) =>
        queryOptions({
            queryKey: fgGroupingKeys.list(query),
            queryFn: () => fgGroupingService.list(query),
            // The read goes through to ERP: a failure waits for the user's Coba Lagi.
            // A validation error never succeeds on a retry, and ERP limits integration requests.
            retry: false,
            // The route loader and the page hook share this entry. A short stale time stops the
            // hook from repeating the request the loader just made.
            staleTime: FG_GROUPING_STALE_MS,
        }),
};
