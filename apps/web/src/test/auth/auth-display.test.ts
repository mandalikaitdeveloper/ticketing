import { describe, expect, it } from "vitest";
import { initialsOf, roleDisplayName } from "@/features/auth/auth-display";
import { makeSession } from "./session.fixture";

describe("roleDisplayName", () => {
    it("joins the division and the position with a middle dot", () => {
        expect(roleDisplayName(makeSession({ division: "Produksi", position: "Staff" }))).toBe("Produksi · Staff");
    });

    it("falls back to the position when the division is missing", () => {
        expect(roleDisplayName(makeSession({ division: null, position: "Staff" }))).toBe("Staff");
    });

    it("falls back to the division when the position is missing", () => {
        expect(roleDisplayName(makeSession({ division: "Produksi", position: null }))).toBe("Produksi");
    });

    it("ignores blank names and tolerates a missing user", () => {
        expect(roleDisplayName(makeSession({ division: " ", position: "" }))).toBe("");
        expect(roleDisplayName(null)).toBe("");
        expect(roleDisplayName(undefined)).toBe("");
    });
});

describe("initialsOf", () => {
    it("takes the first letter of the first two words, upper case", () => {
        expect(initialsOf("mika aditya nugraha")).toBe("MA");
    });

    it("takes one letter for a one-word name", () => {
        expect(initialsOf("Dev")).toBe("D");
    });

    it("falls back to ?? for an empty name or no user", () => {
        expect(initialsOf("  ")).toBe("??");
        expect(initialsOf(null)).toBe("??");
        expect(initialsOf(undefined)).toBe("??");
    });
});
