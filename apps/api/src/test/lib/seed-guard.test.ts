import { describe, expect, test } from "bun:test";
import { assertSeedTarget } from "../../lib/seed-guard.js";

const URL = "postgresql://user:pw@localhost:5432/drp_test?schema=public";

describe("assertSeedTarget", () => {
    test("returns the database name when the confirmation matches", () => {
        expect(assertSeedTarget(URL, "drp_test")).toBe("drp_test");
    });

    test("refuses when no confirmation is given and names the target", () => {
        expect(() => assertSeedTarget(URL, undefined)).toThrow(/SEED_TARGET_DB=drp_test/);
        expect(() => assertSeedTarget(URL, "")).toThrow(/SEED_TARGET_DB=drp_test/);
    });

    test("refuses when the confirmation names a different database", () => {
        expect(() => assertSeedTarget(URL, "drp")).toThrow(/"drp".*"drp_test"/);
    });

    test("refuses when DATABASE_URL is missing or has no database", () => {
        expect(() => assertSeedTarget(undefined, "x")).toThrow(/DATABASE_URL/);
        expect(() => assertSeedTarget("postgresql://localhost:5432/", "x")).toThrow(/DATABASE_URL/);
    });
});
