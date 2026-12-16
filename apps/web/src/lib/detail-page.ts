import { ApiClientError } from "@/lib/api";

// Page helpers for detail pages (kept for the ticket screens, ADR 0011 item 6).

/** Latitude and longitude as one text, or a dash when the record has no complete pair. */
export function formatCoordinates(latitude: number | null, longitude: number | null): string {
    return latitude === null || longitude === null ? "-" : `${latitude}, ${longitude}`;
}

/**
 * A 404 from a detail read (the API has no non-deleted record with the key), or a 422 (the API rejects a
 * key that is not valid). Both mean the same for the user: no such record.
 */
export const isNotFound = (error: unknown): boolean =>
    error instanceof ApiClientError && (error.status === 404 || error.status === 422);
