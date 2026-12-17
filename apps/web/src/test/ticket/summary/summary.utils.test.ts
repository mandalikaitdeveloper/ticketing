import { describe, expect, it } from "vitest";
import { barPercent, counterAccessibleName, counterLabel } from "@/features/ticket/summary/summary.utils";

describe("barPercent", () => {
    it("gives the share of the total, and no bar when the total is 0", () => {
        expect(barPercent(3, 12)).toBe(25);
        expect(barPercent(12, 12)).toBe(100);
        expect(barPercent(0, 12)).toBe(0);
        expect(barPercent(0, 0)).toBeNull();
    });
});

describe("counterLabel (AC10)", () => {
    it("hides 0 and null, shows 1 to 99, and caps at 99+", () => {
        expect(counterLabel(null)).toBeNull();
        expect(counterLabel(0)).toBeNull();
        expect(counterLabel(1)).toBe("1");
        expect(counterLabel(99)).toBe("99");
        expect(counterLabel(100)).toBe("99+");
    });
});

describe("counterAccessibleName", () => {
    it("holds the entry name and the count", () => {
        expect(counterAccessibleName("Antrean Saya", 3)).toBe("Antrean Saya, 3 perlu ditindaklanjuti");
        expect(counterAccessibleName("Penugasan Tiket", 100)).toBe("Penugasan Tiket, lebih dari 99 perlu ditindaklanjuti");
    });
});
