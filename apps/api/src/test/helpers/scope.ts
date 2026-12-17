/**
 * Start of the calling test file, with a margin for clock rounding. Call it once at the top of a file.
 * A cleanup that filters on `created_at >= fileStart()` deletes only rows that this file created.
 * The tables `storage_cleanup`, `sso_sessions`, and `logging_activities` have no owner column to filter on (T06).
 */
export const fileStart = (): Date => new Date(Date.now() - 2_000);
