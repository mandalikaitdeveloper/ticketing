import { z } from "zod";

/**
 * Explicit boundary transforms — replacements for the banned `z.coerce.*`.
 *
 * These are NOT silent coercion: every transform rejects invalid input with a
 * clear error instead of letting `z.coerce` swallow it. They are the single
 * source of truth for "string boundary → strict type" conversions in
 * `@ticketing/shared` schemas.
 *
 * - `zDate`: wire responses/queries carry dates as ISO strings OR native `Date`
 *   (backend mappers/tests); output is always a `Date`.
 * - `zDateTime`: a request time. Only a full timestamp with an offset or `Z`; output is a `Date`.
 * - `zQueryNumber`: URL query/param and CSV cell values arrive as strings, but
 *   application state and validated DTOs already hold numbers — accept both,
 *   output number, reject non-numeric. JSON request bodies use strict z.number().
 * - `zQueryBool`: URL booleans arrive as `"true"`/`"false"` strings.
 */

const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;
const ISO_TIMESTAMP = /^(\d{4})-(\d{2})-(\d{2})T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,3})?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/;

const isValidCalendarDate = (year: number, month: number, day: number): boolean => {
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  );
};

const wireDate = z.string().trim().superRefine((value, ctx) => {
  const dateOnly = DATE_ONLY.exec(value);
  if (dateOnly) {
    const year = Number(dateOnly[1]);
    const month = Number(dateOnly[2]);
    const day = Number(dateOnly[3]);
    if (isValidCalendarDate(year, month, day)) return;
  } else {
    const timestamp = ISO_TIMESTAMP.exec(value);
    if (
      timestamp &&
      isValidCalendarDate(Number(timestamp[1]), Number(timestamp[2]), Number(timestamp[3])) &&
      Number.isFinite(new Date(value).getTime())
    ) return;
  }
  ctx.addIssue({ code: "custom", message: "Tanggal tidak valid" });
}).transform((value) => new Date(value));

export const zDate = z
  .union([z.date(), wireDate], { error: "Tanggal tidak valid" })
  .refine((d) => Number.isFinite(d.getTime()), { message: "Tanggal tidak valid" });

// A request time: a full timestamp with an offset or Z. A date only or a time without an offset fails,
// because zDate reads a date only as 00:00 UTC (api.md → Request and answer shapes). A request carries JSON text, so a Date fails.
// The normalized UTC instant must stay in 1970-01-01 to 9999-12-31, so it has a 4-digit year that zDate reads back.
const MIN_DATE_TIME_MS = Date.UTC(1970, 0, 1);
const MAX_DATE_TIME_MS = Date.UTC(9999, 11, 31, 23, 59, 59, 999);

export const zDateTime = z.string({ message: "Waktu tidak valid" }).trim().superRefine((value, ctx) => {
  const timestamp = ISO_TIMESTAMP.exec(value);
  if (
    timestamp &&
    isValidCalendarDate(Number(timestamp[1]), Number(timestamp[2]), Number(timestamp[3]))
  ) {
    const instant = new Date(value).getTime();
    if (Number.isFinite(instant) && instant >= MIN_DATE_TIME_MS && instant <= MAX_DATE_TIME_MS) return;
  }
  ctx.addIssue({ code: "custom", message: "Waktu tidak valid" });
}).transform((value) => new Date(value));

// A calendar date `YYYY-MM-DD`: a string in, the same string out. It never outputs a Date, so no time zone can move the day (ADR 0017).
export const zCalendarDate = z.string({ message: "Tanggal tidak valid" }).superRefine((value, ctx) => {
  const dateOnly = DATE_ONLY.exec(value);
  if (dateOnly && isValidCalendarDate(Number(dateOnly[1]), Number(dateOnly[2]), Number(dateOnly[3]))) return;
  ctx.addIssue({ code: "custom", message: "Tanggal tidak valid" });
});

export const zQueryNumber = z
  .union([
    z.number(),
    z.string()
      .trim()
      .regex(/^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/, "Harus berupa angka")
      .transform(Number),
  ], { error: "Harus berupa angka" })
  .pipe(z.number().finite("Harus berupa angka"));

export const zQueryBool = z.preprocess(
  (v) => (v === "true" ? true : v === "false" ? false : v),
  z.boolean({ message: "Harus berupa true atau false" }),
);
