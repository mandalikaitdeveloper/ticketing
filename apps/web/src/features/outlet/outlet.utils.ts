import {
    OUTLET_SORT_KEYS,
    QueryOutletListSchema,
    type QueryOutletListDTO,
} from "@ticketing/shared/outlet/outlet.schema";
import { OUTLET_TYPE_LABELS, type OutletType } from "./outlet.labels";

// ── URL search ──

type SortBy = QueryOutletListDTO["sortBy"];
type SortOrder = QueryOutletListDTO["sortOrder"];
type Sort = { sortBy: SortBy; sortOrder: SortOrder };

export const DEFAULT_SORT: Sort = { sortBy: "updated_at", sortOrder: "desc" };

const SEARCH_KEYS = ["page", "take", "search", "type", "sortBy", "sortOrder"] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Parse the URL search with the shared schema, key by key. An invalid value falls back to its own
 * default and an unknown key is dropped, so a bad bookmark still opens the list (ui.md → List state
 * in the URL). The router parses `?search=1001` as a number: an outlet name is still text.
 */
export function normalizeOutletSearch(raw: unknown): QueryOutletListDTO {
    const source = isRecord(raw) ? raw : {};
    const entries: Record<string, unknown> = {};
    for (const key of SEARCH_KEYS) {
        const value = key === "search" && typeof source.search === "number" ? String(source.search) : source[key];
        const parsed = QueryOutletListSchema.shape[key].safeParse(value);
        if (parsed.success && parsed.data !== undefined) entries[key] = parsed.data;
    }
    const whole = QueryOutletListSchema.safeParse(entries);
    if (whole.success) return whole.data;
    // Only the row offset check spans two keys: the page is the key to drop.
    return QueryOutletListSchema.parse({ ...entries, page: 1 });
}

// ── List query ──

type ListSearch = Pick<QueryOutletListDTO, "page" | "take" | "sortBy" | "sortOrder"> &
    Partial<Pick<QueryOutletListDTO, "search" | "type">>;

/** The query for the service and the cache key: the URL search without undefined keys. */
export function toListParams(search: ListSearch): QueryOutletListDTO {
    const params: QueryOutletListDTO = {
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
export function hasActiveCriteria(search: Partial<QueryOutletListDTO>): boolean {
    return (
        search.search !== undefined ||
        search.type !== undefined ||
        (search.sortBy !== undefined && search.sortBy !== DEFAULT_SORT.sortBy) ||
        (search.sortOrder !== undefined && search.sortOrder !== DEFAULT_SORT.sortOrder)
    );
}

// ── Controls ──

export const isSortKey = (id: string): id is SortBy => (OUTLET_SORT_KEYS as readonly string[]).includes(id);

/**
 * The sort after a header click (ui.md → Elements): a new column sorts ascending, the active column
 * flips its order. A column that is not a sort key (Telepon, Pemasok) gives undefined.
 */
export function nextSort(current: Sort, clickedId: string): Sort | undefined {
    if (clickedId === current.sortBy) {
        return { sortBy: current.sortBy, sortOrder: current.sortOrder === "asc" ? "desc" : "asc" };
    }
    return isSortKey(clickedId) ? { sortBy: clickedId, sortOrder: "asc" } : undefined;
}

export const OUTLET_TYPE_FILTER_OPTIONS: { value: OutletType | undefined; label: string }[] = [
    { value: undefined, label: "Semua" },
    { value: "RETAIL", label: OUTLET_TYPE_LABELS.RETAIL },
    { value: "ONLINE", label: OUTLET_TYPE_LABELS.ONLINE },
    { value: "POPUP", label: OUTLET_TYPE_LABELS.POPUP },
];
