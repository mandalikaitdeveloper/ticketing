import { describe, expect, test } from "vitest";
import { holidayQueries } from "@/features/holiday/holiday.queries";

describe("holidayQueries", () => {
    test("the list key holds the year", () => {
        expect(holidayQueries.list({ year: 2027 }).queryKey).toEqual(["holiday", "list", { year: 2027 }]);
        expect(holidayQueries.list({}).queryKey).toEqual(["holiday", "list", {}]);
    });

    test("the list data stays fresh for 30 seconds", () => {
        expect(holidayQueries.list({ year: 2027 }).staleTime).toBe(30_000);
    });
});
