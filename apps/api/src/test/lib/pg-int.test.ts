import { describe, expect, test } from "bun:test";
import { MAX_PG_INT, assertFitsPgInt, fitsPgInt } from "../../lib/pg-int.js";

describe("fitsPgInt", () => {
    test("the Postgres integer range fits, both ends included", () => {
        expect(MAX_PG_INT).toBe(2147483647);
        expect(fitsPgInt(1)).toBe(true);
        expect(fitsPgInt(MAX_PG_INT)).toBe(true);
        expect(fitsPgInt(-MAX_PG_INT - 1)).toBe(true);
    });

    test("a value outside the range, a fraction, and a non-finite value do not fit", () => {
        expect(fitsPgInt(MAX_PG_INT + 1)).toBe(false);
        expect(fitsPgInt(-MAX_PG_INT - 2)).toBe(false);
        expect(fitsPgInt(1.5)).toBe(false);
        expect(fitsPgInt(Number.NaN)).toBe(false);
        expect(fitsPgInt(Number.POSITIVE_INFINITY)).toBe(false);
    });
});

describe("assertFitsPgInt", () => {
    test("throws the error of the caller for a value that does not fit, and returns for one that fits", () => {
        const notFound = () => new Error("missing");

        expect(() => assertFitsPgInt(MAX_PG_INT, notFound)).not.toThrow();
        expect(() => assertFitsPgInt(MAX_PG_INT + 1, notFound)).toThrow("missing");
    });
});
