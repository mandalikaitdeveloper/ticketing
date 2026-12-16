import { queryOptions } from "@tanstack/react-query";
import type { QueryFinishedGoodsListDTO } from "@ticketing/shared/finished-goods/finished-goods.schema";
import * as finishedGoodsService from "./finished-goods.service";

// Default page size (docs/modules/finished-goods/ui.md → List loading mode).
export const FINISHED_GOODS_PAGE_SIZE = 25;

export const FINISHED_GOODS_STALE_MS = 30_000;

// Category and size lists change rarely: ERP master data.
export const FINISHED_GOODS_OPTIONS_STALE_MS = 300_000;

export const finishedGoodsKeys = {
    all: ["finished-goods"] as const,
    list: (query: QueryFinishedGoodsListDTO) => [...finishedGoodsKeys.all, "list", query] as const,
    filterOptions: () => [...finishedGoodsKeys.all, "filter-options"] as const,
};

export const finishedGoodsQueries = {
    list: (query: QueryFinishedGoodsListDTO) =>
        queryOptions({
            queryKey: finishedGoodsKeys.list(query),
            queryFn: () => finishedGoodsService.list(query),
            // The catalog is read-through: a failure waits for the user's Coba Lagi.
            // A validation error never succeeds on a retry, and ERP limits catalog requests.
            retry: false,
            // The route loader and the page hook share this entry. A short stale time stops the
            // hook from repeating the request the loader just made, and a page the user
            // revisits later than this refetches from ERP.
            staleTime: FINISHED_GOODS_STALE_MS,
        }),
    // Independent of the list: an options failure never blocks the products.
    filterOptions: () =>
        queryOptions({
            queryKey: finishedGoodsKeys.filterOptions(),
            queryFn: () => finishedGoodsService.filterOptions(),
            retry: false,
            staleTime: FINISHED_GOODS_OPTIONS_STALE_MS,
        }),
};
