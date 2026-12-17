import { describe, expect, test } from "vitest";
import { ApiClientError } from "@/lib/api";
import {
    HolidayCreateFormSchema, holidayConflictMessage, holidayPickerMonth, toHolidayCreateRequest, toHolidayCreateFormValues,
} from "@/features/holiday/holiday-form.schema";

describe("holidayPickerMonth", () => {
    const now = new Date(2026, 11, 17);

    test("opens at January of a selected year that is not the current year", () => {
        expect(holidayPickerMonth(2027, now)).toEqual(new Date(2027, 0, 1));
        expect(holidayPickerMonth(2025, now)).toEqual(new Date(2025, 0, 1));
    });

    test("opens at the current month for the current year", () => {
        expect(holidayPickerMonth(2026, now)).toEqual(new Date(2026, 11, 1));
    });
});

const messageAt = (result: ReturnType<typeof HolidayCreateFormSchema.safeParse>, path: string): string | undefined =>
    result.success ? undefined : result.error.issues.find((issue) => issue.path.join(".") === path)?.message;

describe("HolidayCreateFormSchema", () => {
    test("accepts one date and a name", () => {
        expect(HolidayCreateFormSchema.safeParse({ start_date: "2026-12-25", name: "Natal" }).success).toBe(true);
    });

    test("an empty start date names the field", () => {
        const result = HolidayCreateFormSchema.safeParse({ start_date: "", name: "Natal" });
        expect(messageAt(result, "start_date")).toBe("Tanggal Mulai wajib diisi.");
    });

    test("an end date before the start date uses the shared message", () => {
        const result = HolidayCreateFormSchema.safeParse({ start_date: "2026-12-25", end_date: "2026-12-24", name: "Natal" });
        expect(messageAt(result, "end_date")).toBe("Tanggal Selesai tidak boleh sebelum Tanggal Mulai.");
    });

    test("a range over 14 dates uses the shared message", () => {
        const result = HolidayCreateFormSchema.safeParse({ start_date: "2026-12-01", end_date: "2026-12-15", name: "Cuti" });
        expect(messageAt(result, "end_date")).toBe("Rentang paling banyak 14 hari.");
    });

    test("a blank name uses the shared message", () => {
        const result = HolidayCreateFormSchema.safeParse({ start_date: "2026-12-25", name: "   " });
        expect(messageAt(result, "name")).toBe("Nama Hari Libur wajib diisi.");
    });
});

describe("toHolidayCreateFormValues", () => {
    test("starts empty", () => {
        expect(toHolidayCreateFormValues()).toEqual({ start_date: "", end_date: undefined, name: "" });
    });
});

describe("toHolidayCreateRequest", () => {
    test("sends the date-only strings and the name", () => {
        const values = HolidayCreateFormSchema.parse({ start_date: "2026-12-24", end_date: "2026-12-26", name: " Natal " });
        expect(toHolidayCreateRequest(values)).toEqual({ start_date: "2026-12-24", end_date: "2026-12-26", name: "Natal" });
    });

    test("sends no end date when none is filled", () => {
        const values = HolidayCreateFormSchema.parse({ start_date: "2026-12-25", name: "Natal" });
        expect(toHolidayCreateRequest(values)).toEqual({ start_date: "2026-12-25", name: "Natal" });
        expect("end_date" in toHolidayCreateRequest(values)).toBe(false);
    });
});

describe("holidayConflictMessage", () => {
    const conflict = (dates: string[]) =>
        new ApiClientError(409, "x", { code: "HOLIDAY_DATE_TAKEN", details: { dates } });

    test("names the dates that exist already", () => {
        expect(holidayConflictMessage(conflict(["2026-12-25"]))).toBe("Tanggal berikut sudah tercatat sebagai hari libur: 25 Des 2026.");
        expect(holidayConflictMessage(conflict(["2026-12-25", "2026-12-26"])))
            .toBe("Tanggal berikut sudah tercatat sebagai hari libur: 25 Des 2026, 26 Des 2026.");
    });

    test("returns null for any other error", () => {
        expect(holidayConflictMessage(new ApiClientError(409, "x", { code: "OTHER" }))).toBeNull();
        expect(holidayConflictMessage(new ApiClientError(422, "x"))).toBeNull();
        expect(holidayConflictMessage(new Error("boom"))).toBeNull();
    });
});
