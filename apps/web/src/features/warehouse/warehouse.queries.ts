import { queryOptions } from "@tanstack/react-query";
import type { QueryWarehouseListDTO } from "@ticketing/shared/warehouse/warehouse.schema";
import * as warehouseService from "./warehouse.service";

// Default page size (docs/modules/warehouse/ui.md → List loading mode).
export const WAREHOUSE_PAGE_SIZE = 25;

export const WAREHOUSE_STALE_MS = 30_000;

export const warehouseKeys = {
    all: ["warehouse"] as const,
    list: (query: QueryWarehouseListDTO) => [...warehouseKeys.all, "list", query] as const,
    detail: (slug: string) => [...warehouseKeys.all, "detail", slug] as const,
};

export const warehouseQueries = {
    list: (query: QueryWarehouseListDTO) =>
        queryOptions({
            queryKey: warehouseKeys.list(query),
            queryFn: () => warehouseService.list(query),
            // The read goes through to ERP: a failure waits for the user's Coba Lagi.
            // A validation error never succeeds on a retry, and ERP limits integration requests.
            retry: false,
            // The route loader and the page hook share this entry. A short stale time stops the
            // hook from repeating the request the loader just made.
            staleTime: WAREHOUSE_STALE_MS,
        }),
    detail: (slug: string) =>
        queryOptions({
            queryKey: warehouseKeys.detail(slug),
            queryFn: () => warehouseService.detail(slug),
            retry: false,
            staleTime: WAREHOUSE_STALE_MS,
        }),
};
