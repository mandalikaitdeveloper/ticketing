import { describe, expect, it } from "vitest";
import {
    NO_DATA_TEXT, formatAverage, formatDataTime, formatDuration, formatTargetTime,
} from "@/features/ticket/dashboard/dashboard.utils";

describe("formatDuration", () => {
    it.each([
        [0, "0 menit"], [59, "59 menit"], [60, "1 jam"], [62, "1 jam 2 menit"], [180, "3 jam"],
        [195, "3 jam 15 menit"], [260, "4 jam 20 menit"], [270, "4 jam 30 menit"],
        [1440, "1 hari"], [1500, "1 hari 1 jam"], [1530, "1 hari 1 jam"], [4320, "3 hari"],
    ])("formats %i minutes as %s", (minutes, text) => {
        expect(formatDuration(minutes)).toBe(text);
    });
});

describe("formatAverage", () => {
    it("formats a number and shows 'Belum ada data' for null (AC16, AC31)", () => {
        expect(formatAverage(120)).toBe("2 jam");
        expect(formatAverage(30)).toBe("30 menit");
        expect(formatAverage(null)).toBe(NO_DATA_TEXT);
        expect(NO_DATA_TEXT).toBe("Belum ada data");
    });
});

describe("time formats in Asia/Jakarta", () => {
    it("formats the data time as 'Data pukul HH.mm'", () => {
        expect(formatDataTime(new Date("2027-01-18T03:00:00Z"))).toBe("Data pukul 10.00");
        expect(formatDataTime(new Date("2027-01-18T16:30:00Z"))).toBe("Data pukul 23.30");
        expect(formatDataTime(new Date("2027-01-18T17:05:00Z"))).toBe("Data pukul 00.05");
    });

    it("formats a target time as 'D Mon YYYY, HH.mm'", () => {
        expect(formatTargetTime(new Date("2027-01-15T03:00:00Z"))).toBe("15 Jan 2027, 10.00");
        expect(formatTargetTime(new Date("2027-05-02T22:30:00Z"))).toBe("3 Mei 2027, 05.30");
    });
});
