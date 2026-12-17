/** The largest value of a Postgres `integer` column. A larger value in a query makes Postgres fail, and the API answers 500. */
export const MAX_PG_INT = 2_147_483_647;

/** True when the value fits a Postgres `integer` column, so it can be a query parameter for one. */
export const fitsPgInt = (value: number): boolean => Number.isInteger(value) && value >= -MAX_PG_INT - 1 && value <= MAX_PG_INT;

/**
 * Stop a value that no row can hold. A client id or number above the column maximum names no row, so it answers like a missing
 * row: the caller passes the not-found error of its route. Call it before the first query that uses the value.
 */
export function assertFitsPgInt(value: number, notFound: () => Error): void {
    if (!fitsPgInt(value)) throw notFound();
}
