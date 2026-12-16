import { describe, expect, it } from "vitest";
import { DEFAULT_BRAND_NAME, resolveBrand } from "@/lib/brand";

describe("resolveBrand", () => {
    it("uses the name from the env", () => {
        expect(resolveBrand({ VITE_BRAND_NAME: "Contoh" })).toEqual({ name: "Contoh" });
    });

    it("trims the env value", () => {
        expect(resolveBrand({ VITE_BRAND_NAME: "  Uji " })).toEqual({ name: "Uji" });
    });

    it("falls back to a neutral brand when the env is empty or blank", () => {
        expect(DEFAULT_BRAND_NAME).toBe("Ticketing");
        expect(resolveBrand({})).toEqual({ name: "Ticketing" });
        expect(resolveBrand({ VITE_BRAND_NAME: "   " })).toEqual({ name: "Ticketing" });
    });

    it("returns a frozen object", () => {
        expect(Object.isFrozen(resolveBrand({ VITE_BRAND_NAME: "Contoh" }))).toBe(true);
    });
});
