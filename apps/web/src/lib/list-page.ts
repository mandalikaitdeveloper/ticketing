import { ApiClientError } from "@/lib/api";

// Page helpers that every paged list shares (kept for the ticket screens, ADR 0011 item 6).

const SEARCH_MAX_LENGTH = 100;

/** Same rule as the shared query schemas: trim, bound to 100 characters, blank means absent. */
export function normalizeSearchInput(value: string): string | undefined {
    const bounded = value.trim().slice(0, SEARCH_MAX_LENGTH).trim();
    return bounded === "" ? undefined : bounded;
}

/** A 401 or 403 from the API: the user may not read the list (anymore). */
export const isAuthError = (error: unknown): boolean =>
    error instanceof ApiClientError && (error.status === 401 || error.status === 403);

export function lastPage(total: number, take: number): number {
    return Math.max(1, Math.ceil(total / take));
}

/**
 * The page to recover to when the response is an empty page beyond the last one, else null.
 * The total is the truth: zero matches recover to page 1, so a filter that empties a later page works.
 */
export function outOfRangePage(data: { items: readonly unknown[]; total: number; page: number; take: number }): number | null {
    if (data.page <= 1 || data.items.length > 0) return null;
    const last = lastPage(data.total, data.take);
    return last < data.page ? last : null;
}
