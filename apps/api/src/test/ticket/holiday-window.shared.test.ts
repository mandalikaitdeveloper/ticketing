import { describe, expect, mock, test } from "bun:test";
import { loadHolidayDates } from "../../modules/application/ticket/internal/holiday-window.shared.js";

// A02 (D03, R011): a read inside a transaction goes through the transaction client, never the global `prisma`.
describe("loadHolidayDates client argument (A02)", () => {
    test("reads through the client that the caller passes", async () => {
        const findMany = mock(async () => [{ date: new Date("2027-01-20T00:00:00.000Z") }]);

        const dates = await loadHolidayDates(new Date("2027-01-15T03:00:00.000Z"), { holiday: { findMany } } as never);

        expect(findMany).toHaveBeenCalledTimes(1);
        expect([...dates]).toEqual(["2027-01-20"]);
    });
});
