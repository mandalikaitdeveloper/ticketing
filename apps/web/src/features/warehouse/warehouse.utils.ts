import { QueryWarehouseListSchema, type QueryWarehouseListDTO } from "@ticketing/shared/warehouse/warehouse.schema";
import { WAREHOUSE_TYPE_LABELS, type WarehouseType } from "./warehouse.labels";

// ── URL search ──

type SortBy = QueryWarehouseListDTO["sortBy"];
type SortOrder = QueryWarehouseListDTO["sortOrder"];

export const DEFAULT_SORT: { sortBy: SortBy; sortOrder: SortOrder } = { sortBy: "updated_at", sortOrder: "desc" };

const SEARCH_KEYS = ["page", "take", "search", "type", "sortBy", "sortOrder"] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Parse the URL search with the shared schema, key by key. An invalid value falls back to its own
 * default and an unknown key is dropped, so a bad bookmark still opens the list (ui.md → List state
 * in the URL). The router parses `?search=1001` as a number: a warehouse name is still text.
 */
export function normalizeWarehouseSearch(raw: unknown): QueryWarehouseListDTO {
    const source = isRecord(raw) ? raw : {};
    const entries: Record<string, unknown> = {};
    for (const key of SEARCH_KEYS) {
        const value = key === "search" && typeof source.search === "number" ? String(source.search) : source[key];
        const parsed = QueryWarehouseListSchema.shape[key].safeParse(value);
        if (parsed.success && parsed.data !== undefined) entries[key] = parsed.data;
    }
    const whole = QueryWarehouseListSchema.safeParse(entries);
    if (whole.success) return whole.data;
    // Only the row offset check spans two keys: the page is the key to drop.
    return QueryWarehouseListSchema.parse({ ...entries, page: 1 });
}

// ── List query ──

type ListSearch = Pick<QueryWarehouseListDTO, "page" | "take" | "sortBy" | "sortOrder"> &
    Partial<Pick<QueryWarehouseListDTO, "search" | "type">>;

/** The query for the service and the cache key: the URL search without undefined keys. */
export function toListParams(search: ListSearch): QueryWarehouseListDTO {
    const params: QueryWarehouseListDTO = {
        page: search.page,
        take: search.take,
        sortBy: search.sortBy,
        sortOrder: search.sortOrder,
    };
    if (search.search !== undefined) params.search = search.search;
    if (search.type !== undefined) params.type = search.type;
    return params;
}

/** True when the search, the type, or a non-default sort is active. Page and take do not count. */
export function hasActiveCriteria(search: Partial<QueryWarehouseListDTO>): boolean {
    return (
        search.search !== undefined ||
        search.type !== undefined ||
        (search.sortBy !== undefined && search.sortBy !== DEFAULT_SORT.sortBy) ||
        (search.sortOrder !== undefined && search.sortOrder !== DEFAULT_SORT.sortOrder)
    );
}

// ── Controls ──

export type WarehouseSortOption = { value: string; label: string; sortBy: SortBy; sortOrder: SortOrder };

export const sortOptionValue = (sortBy: SortBy, sortOrder: SortOrder): string => `${sortBy}:${sortOrder}`;

const sortOption = (label: string, sortBy: SortBy, sortOrder: SortOrder): WarehouseSortOption => ({
    value: sortOptionValue(sortBy, sortOrder),
    label,
    sortBy,
    sortOrder,
});

// The six options in the order of docs/modules/warehouse/ui.md → List.
export const WAREHOUSE_SORT_OPTIONS: WarehouseSortOption[] = [
    sortOption("Nama (A-Z)", "name", "asc"),
    sortOption("Nama (Z-A)", "name", "desc"),
    sortOption("Terbaru Diperbarui", "updated_at", "desc"),
    sortOption("Terlama Diperbarui", "updated_at", "asc"),
    sortOption("Terbaru Dibuat", "created_at", "desc"),
    sortOption("Terlama Dibuat", "created_at", "asc"),
];

/** The sort pair of a select value, or undefined for a value outside the six options. */
export function sortFromOptionValue(value: string): Pick<QueryWarehouseListDTO, "sortBy" | "sortOrder"> | undefined {
    const option = WAREHOUSE_SORT_OPTIONS.find((candidate) => candidate.value === value);
    return option ? { sortBy: option.sortBy, sortOrder: option.sortOrder } : undefined;
}

export const WAREHOUSE_TYPE_FILTER_OPTIONS: { value: WarehouseType | undefined; label: string }[] = [
    { value: undefined, label: "Semua" },
    { value: "FINISH_GOODS", label: WAREHOUSE_TYPE_LABELS.FINISH_GOODS },
    { value: "RAW_MATERIAL", label: WAREHOUSE_TYPE_LABELS.RAW_MATERIAL },
];
