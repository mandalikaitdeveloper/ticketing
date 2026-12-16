import {
    QueryFgGroupingSchema,
    type QueryFgGroupingDTO,
    type ResponseFgGroupingItemDTO,
} from "@ticketing/shared/fg-grouping/fg-grouping.schema";

// ── URL search ──

const SEARCH_KEYS = ["page", "take", "search"] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Parse the URL search with the shared schema, key by key. An invalid value falls back to its own
 * default and an unknown key is dropped, so a bad bookmark still opens the list. The router parses
 * `?search=1001` as a number: a group name or product code is still text.
 */
export function normalizeFgGroupingSearch(raw: unknown): QueryFgGroupingDTO {
    const source = isRecord(raw) ? raw : {};
    const entries: Record<string, unknown> = {};
    for (const key of SEARCH_KEYS) {
        const value = key === "search" && typeof source.search === "number" ? String(source.search) : source[key];
        const parsed = QueryFgGroupingSchema.shape[key].safeParse(value);
        if (parsed.success && parsed.data !== undefined) entries[key] = parsed.data;
    }
    const whole = QueryFgGroupingSchema.safeParse(entries);
    if (whole.success) return whole.data;
    // Only the row offset check spans two keys: the page is the key to drop.
    return QueryFgGroupingSchema.parse({ ...entries, page: 1 });
}

// ── List query ──

type ListSearch = Pick<QueryFgGroupingDTO, "page" | "take"> & Partial<Pick<QueryFgGroupingDTO, "search">>;

/** The query for the service and the cache key: the URL search without an undefined search. */
export function toListParams(search: ListSearch): QueryFgGroupingDTO {
    const params: QueryFgGroupingDTO = { page: search.page, take: search.take };
    if (search.search !== undefined) params.search = search.search;
    return params;
}

/** True when a search narrows the list. Page and take do not count. */
export function hasActiveCriteria(search: Partial<QueryFgGroupingDTO>): boolean {
    return search.search !== undefined;
}

// ── Display ──

export const UNGROUPED_LABEL = "Belum Dikelompokkan";

/** Header text of a section: the group name, or Belum Dikelompokkan for the ungrouped section. */
export const groupTitle = (item: Pick<ResponseFgGroupingItemDTO, "kind" | "name">): string =>
    item.kind === "UNGROUPED" || item.name === null ? UNGROUPED_LABEL : item.name;

/** True when ERP sent fewer members than the section holds (BR14 cap). */
export const isTruncated = (item: Pick<ResponseFgGroupingItemDTO, "member_count" | "members">): boolean =>
    item.member_count > item.members.length;
