import { apiErrorCode, ApiClientError } from "@/lib/api";
import { formatWaitMoment } from "../ticket.labels";

/** `code` of the 409 that refuses a close inside the grace period (BR22). */
export const GRACE_PERIOD_ACTIVE_CODE = "GRACE_PERIOD_ACTIVE";
/** `code` of the 409 that refuses a close without response before its moment (S10 BR13). */
export const RESPONSE_WAIT_ACTIVE_CODE = "RESPONSE_WAIT_ACTIVE";
const IDEMPOTENCY_CONFLICT_CODE = "IDEMPOTENCY_CONFLICT";

/** These 409 answers have their own message in the dialog, so the hook neither toasts nor reloads for them. */
const DIALOG_CONFLICTS: ReadonlySet<string> = new Set([GRACE_PERIOD_ACTIVE_CODE, RESPONSE_WAIT_ACTIVE_CODE, IDEMPOTENCY_CONFLICT_CODE]);

export const isDialogConflict = (error: ApiClientError): boolean => {
    const code = apiErrorCode(error);
    return error.status === 409 && code !== undefined && DIALOG_CONFLICTS.has(code);
};

/** A wait conflict refreshes the views (its flag was stale) but shows no generic "changed" toast. */
export const isWaitConflict = (error: ApiClientError): boolean => {
    const code = apiErrorCode(error);
    return error.status === 409 && (code === GRACE_PERIOD_ACTIVE_CODE || code === RESPONSE_WAIT_ACTIVE_CODE);
};

/** The moment that the server names in the `details` of a wait conflict (`close_allowed_at` or `no_response_close_at`). */
export function conflictMoment(error: unknown, field: "close_allowed_at" | "no_response_close_at"): string | undefined {
    if (!(error instanceof ApiClientError)) return undefined;
    const body = error.body;
    if (typeof body !== "object" || body === null || !("details" in body)) return undefined;
    const details = body.details;
    if (typeof details !== "object" || details === null || !(field in details)) return undefined;
    const value = (details as Record<string, unknown>)[field];
    return typeof value === "string" ? value : undefined;
}

/**
 * Toast text for a wait conflict, in Asia/Jakarta. The moment comes from the server `details`, or from the answer
 * the page already holds. The web compares no time (S10 BR24).
 */
export function waitConflictText(
    error: unknown, kind: "close" | "close_without_response", fallback?: Date | string | null,
): string | undefined {
    if (!(error instanceof ApiClientError) || error.status !== 409) return undefined;
    const code = apiErrorCode(error);
    if (kind === "close" && code !== GRACE_PERIOD_ACTIVE_CODE) return undefined;
    if (kind === "close_without_response" && code !== RESPONSE_WAIT_ACTIVE_CODE) return undefined;
    const moment = conflictMoment(error, kind === "close" ? "close_allowed_at" : "no_response_close_at") ?? fallback;
    const base = kind === "close" ? "Tiket belum dapat ditutup" : "Tiket belum dapat ditutup tanpa tanggapan";
    return moment ? `${base}. Dapat ditutup mulai ${formatWaitMoment(moment)}.` : `${base}.`;
}
