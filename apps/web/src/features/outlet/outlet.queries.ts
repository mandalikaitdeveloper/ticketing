import { queryOptions } from "@tanstack/react-query";
import type { QueryOutletListDTO } from "@ticketing/shared/outlet/outlet.schema";
import * as outletService from "./outlet.service";

// Default page size (docs/modules/outlet/ui.md → List loading mode).
export const OUTLET_PAGE_SIZE = 25;

export const OUTLET_STALE_MS = 30_000;

export const outletKeys = {
    all: ["outlet"] as const,
    list: (query: QueryOutletListDTO) => [...outletKeys.all, "list", query] as const,
    detail: (code: string) => [...outletKeys.all, "detail", code] as const,
};

export const outletQueries = {
    list: (query: QueryOutletListDTO) =>
        queryOptions({
            queryKey: outletKeys.list(query),
            queryFn: () => outletService.list(query),
            // The read goes through to ERP: a failure waits for the user's Coba Lagi.
            // A validation error never succeeds on a retry, and ERP limits integration requests.
            retry: false,
            // The route loader and the page hook share this entry. A short stale time stops the
            // hook from repeating the request the loader just made.
            staleTime: OUTLET_STALE_MS,
        }),
    detail: (code: string) =>
        queryOptions({
            queryKey: outletKeys.detail(code),
            queryFn: () => outletService.detail(code),
            retry: false,
            staleTime: OUTLET_STALE_MS,
        }),
};
