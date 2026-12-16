import {
    FINISHED_GOODS_GENDER_FILTER_VALUES,
    FINISHED_GOODS_STATUS_FILTER_VALUES,
    QueryFinishedGoodsListSchema,
    type QueryFinishedGoodsListDTO,
    type ResponseFinishedGoodsFilterOptionsDTO,
} from "@ticketing/shared/finished-goods/finished-goods.schema";
import { formatNumber } from "@/lib/utils";
import { finishedGoodsStatusLabel } from "./finished-goods.labels";

// ── URL search ──

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

// The router parses `?search=1001` as a number. A product code or slug is still text.
const TEXT_KEYS = ["search", "category_slug"] as const;

/** Raw URL search without the legacy `cursor` key; a numeric search or slug becomes text. */
function withoutLegacyKeys(raw: unknown): unknown {
    if (!isRecord(raw)) return raw;
    const next: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(raw)) {
        if (key === "cursor") continue;
        next[key] = (TEXT_KEYS as readonly string[]).includes(key) && typeof value === "number" ? String(value) : value;
    }
    return next;
}

/** True when an old bookmark still carries `cursor`. The route replaces such a URL at page 1. */
export function hasLegacyCursor(raw: unknown): boolean {
    return isRecord(raw) && "cursor" in raw;
}

/** Parse the URL search with the shared schema. A legacy cursor is dropped, never rejected. */
export function normalizeListSearch(raw: unknown): QueryFinishedGoodsListDTO {
    return QueryFinishedGoodsListSchema.parse(withoutLegacyKeys(raw));
}

const SALVAGE_KEYS = ["take", "search", "category_slug", "size", "status", "gender"] as const;

/**
 * Page 1 with every valid criterion of a raw URL search. The cursor, the old page, unknown keys,
 * and invalid values are dropped. Used by the legacy redirect and the invalid-URL recovery.
 */
export function firstPageSearch(raw: unknown): Partial<QueryFinishedGoodsListDTO> & { page: 1 } {
    const result: Partial<QueryFinishedGoodsListDTO> & { page: 1 } = { page: 1 };
    const source = withoutLegacyKeys(raw);
    if (!isRecord(source)) return result;
    const entries: Record<string, unknown> = {};
    for (const key of SALVAGE_KEYS) {
        const value = source[key];
        if (value === undefined) continue;
        const parsed = QueryFinishedGoodsListSchema.shape[key].safeParse(value);
        if (parsed.success && parsed.data !== undefined) entries[key] = parsed.data;
    }
    return Object.assign(result, entries);
}

function zodIssues(error: unknown): readonly unknown[] | undefined {
    if (typeof error !== "object" || error === null) return undefined;
    if ("issues" in error && Array.isArray(error.issues)) return error.issues;
    return undefined;
}

/**
 * True when the URL search cannot be used: the shared schema rejected a key, directly or as the
 * cause of the router's search error. An API error is never an invalid URL.
 */
export function isInvalidSearch(error: unknown): boolean {
    if (zodIssues(error)) return true;
    return error instanceof Error && error.cause !== undefined ? isInvalidSearch(error.cause) : false;
}

// ── List query and pages ──

type ListCriteria = Partial<Pick<QueryFinishedGoodsListDTO, "search" | "category_slug" | "size" | "status" | "gender">>;
type ListSearch = ListCriteria & Pick<QueryFinishedGoodsListDTO, "page" | "take">;

/** The query for the service and the cache key: the URL search without undefined keys. */
export function toListParams(search: ListSearch): QueryFinishedGoodsListDTO {
    const params: QueryFinishedGoodsListDTO = { page: search.page, take: search.take };
    if (search.search !== undefined) params.search = search.search;
    if (search.category_slug !== undefined) params.category_slug = search.category_slug;
    if (search.size !== undefined) params.size = search.size;
    if (search.status !== undefined) params.status = search.status;
    if (search.gender !== undefined) params.gender = search.gender;
    return params;
}

/** True when the search or any of the four filters narrows the list. Page and take do not count. */
export function hasActiveCriteria(search: Partial<QueryFinishedGoodsListDTO>): boolean {
    return (
        search.search !== undefined ||
        search.category_slug !== undefined ||
        search.size !== undefined ||
        search.status !== undefined ||
        search.gender !== undefined
    );
}

// ── Filter options ──

export type FilterOption = { value: string | number; label: string };

/**
 * Category choices from the option page. A selected slug outside it keeps its place with the slug
 * as label, so a reload, a failed option request, or a category past the bound never loses the filter.
 */
export function categoryOptions(
    options: Pick<ResponseFinishedGoodsFilterOptionsDTO, "categories"> | undefined,
    selected: string | undefined,
): FilterOption[] {
    const mapped = (options?.categories ?? []).map((category) => ({ value: category.slug, label: category.name }));
    if (selected === undefined || mapped.some((option) => option.value === selected)) return mapped;
    return [{ value: selected, label: selected }, ...mapped];
}

export function sizeOptions(
    options: Pick<ResponseFinishedGoodsFilterOptionsDTO, "sizes"> | undefined,
    selected: number | undefined,
): FilterOption[] {
    const mapped = (options?.sizes ?? []).map((size) => ({ value: size, label: formatNumber(size) }));
    if (selected === undefined || mapped.some((option) => option.value === selected)) return mapped;
    return [{ value: selected, label: formatNumber(selected) }, ...mapped];
}

export const STATUS_FILTER_OPTIONS: FilterOption[] = FINISHED_GOODS_STATUS_FILTER_VALUES.map((status) => ({
    value: status,
    label: finishedGoodsStatusLabel(status).label,
}));

const GENDER_LABELS: Record<(typeof FINISHED_GOODS_GENDER_FILTER_VALUES)[number], string> = {
    WOMEN: "Women",
    MEN: "Men",
    UNISEX: "Unisex",
};

export const GENDER_FILTER_OPTIONS: FilterOption[] = FINISHED_GOODS_GENDER_FILTER_VALUES.map((gender) => ({
    value: gender,
    label: GENDER_LABELS[gender],
}));
