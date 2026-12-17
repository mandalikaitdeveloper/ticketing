import { describe, expect, it } from "vitest";
import { parseWibTarget, toWibFields } from "@/lib/wib-datetime";

describe("WIB target fields", () => {
    it("keeps the Jakarta day across UTC midnight and supplies the offset", () => {
        expect(toWibFields("2026-12-17T18:30:00Z")).toEqual({ date: "2026-12-18", time: "01:30" });
        expect(parseWibTarget("2026-12-18", "01:30")).toBe("2026-12-18T01:30:00+07:00");
    });

    it.each([["2026-02-29", "10:30"], ["2026-12-18", "24:00"], ["2026-12-18", ""], ["", "10:30"]])(
        "rejects the invalid target %s %s", (date, time) => expect(parseWibTarget(date, time)).toBeUndefined(),
    );
});
