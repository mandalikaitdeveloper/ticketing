import { z } from "zod";
import { ApiClientError } from "@/lib/api";
import { zCalendarDate } from "@ticketing/shared/lib/boundary";
import {
    RequestHolidayCreateSchema, type RequestHolidayCreateDTO,
} from "@ticketing/shared/holiday/holiday.schema";
import { holidayShortDateLabel } from "./holiday.labels";

// The empty picker holds "": it gets its own message before the calendar check. The range and name rules stay in the shared schema.
export const HolidayCreateFormSchema = RequestHolidayCreateSchema.safeExtend({
    start_date: z.string({ message: "Tanggal Mulai wajib diisi." }).min(1, "Tanggal Mulai wajib diisi.").pipe(zCalendarDate),
});
export type HolidayCreateFormValues = z.input<typeof HolidayCreateFormSchema>;

export const toHolidayCreateFormValues = (): HolidayCreateFormValues => ({ start_date: "", end_date: undefined, name: "" });

/**
 * The month where the date pickers of the add dialog open (holiday ui.md → Tanggal Mulai). The first month of the
 * selected year of the list, or the current month when that year is the current year.
 */
export const holidayPickerMonth = (year: number, now: Date = new Date()): Date =>
    year === now.getFullYear() ? new Date(year, now.getMonth(), 1) : new Date(year, 0, 1);

// The picker sends date-only strings. An empty end date means one date, so the request carries none.
export function toHolidayCreateRequest(values: z.output<typeof HolidayCreateFormSchema>): RequestHolidayCreateDTO {
    return {
        start_date: values.start_date,
        ...(values.end_date ? { end_date: values.end_date } : {}),
        name: values.name,
    };
}

const isDateList = (value: unknown): value is string[] =>
    Array.isArray(value) && value.every((item) => typeof item === "string");

// 409 HOLIDAY_DATE_TAKEN lists the dates in `details.dates` (api.md). Other errors give null.
export function holidayConflictMessage(error: unknown): string | null {
    if (!(error instanceof ApiClientError) || error.status !== 409) return null;
    const body = error.body;
    if (typeof body !== "object" || body === null || !("code" in body) || body.code !== "HOLIDAY_DATE_TAKEN") return null;
    const details = "details" in body ? body.details : undefined;
    const dates = typeof details === "object" && details !== null && "dates" in details ? details.dates : undefined;
    if (!isDateList(dates) || dates.length === 0) return null;
    return `Tanggal berikut sudah tercatat sebagai hari libur: ${dates.map(holidayShortDateLabel).join(", ")}.`;
}

// handleApiFormError handles only 400/422 with details; other statuses need a root message.
export const formErrorMessage = (error: unknown): string =>
    error instanceof ApiClientError && error.message ? error.message : "Terjadi kesalahan. Coba lagi.";
