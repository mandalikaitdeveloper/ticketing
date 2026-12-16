import { describe, expect, it } from "vitest";
import { finishedGoodsStatusLabel } from "@/features/finished-goods/finished-goods.labels";

describe("finishedGoodsStatusLabel", () => {
    it.each([
        ["PENDING", "Pending", "warning"],
        ["ACTIVE", "Aktif", "success"],
        ["FAVOURITE", "Favorit", "warning"],
        ["DISCONTINUE", "Discontinue", "destructive"],
        ["NEW_LAUNCHING", "New Launching", "info"],
    ])("maps %s to %s with the %s tone", (status, label, tone) => {
        expect(finishedGoodsStatusLabel(status)).toEqual({ label, tone });
    });

    it("keeps the ERP text of an unknown status with the secondary tone", () => {
        expect(finishedGoodsStatusLabel("SEASONAL")).toEqual({ label: "SEASONAL", tone: "secondary" });
    });

    it("does not treat an inherited object key as a known status", () => {
        expect(finishedGoodsStatusLabel("constructor")).toEqual({ label: "constructor", tone: "secondary" });
        expect(finishedGoodsStatusLabel("toString")).toEqual({ label: "toString", tone: "secondary" });
    });
});
