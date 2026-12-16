import { describe, expect, it } from "vitest";
import { OUTLET_TYPE_LABELS } from "@/features/outlet/outlet.labels";
import {
    DEFAULT_SORT,
    OUTLET_TYPE_FILTER_OPTIONS,
    hasActiveCriteria,
    nextSort,
    normalizeOutletSearch,
    toListParams,
} from "@/features/outlet/outlet.utils";

const DEFAULTS = { page: 1, take: 25, search: undefined, sortBy: "updated_at", sortOrder: "desc" };

describe("normalizeOutletSearch", () => {
    it("defaults page 1, take 25, and the updated_at desc sort", () => {
        expect(normalizeOutletSearch({})).toEqual(DEFAULTS);
        expect(normalizeOutletSearch(undefined)).toEqual(DEFAULTS);
    });

    it("parses every criterion together, from URL strings too", () => {
        expect(
            normalizeOutletSearch({ page: "3", take: "50", search: " mall ", type: "POPUP", sortBy: "code", sortOrder: "asc" }),
        ).toEqual({ page: 3, take: 50, search: "mall", type: "POPUP", sortBy: "code", sortOrder: "asc" });
    });

    it("keeps a numeric search as text", () => {
        expect(normalizeOutletSearch({ search: 1001 })).toMatchObject({ search: "1001" });
    });

    it("falls back to the default of an invalid value, key by key", () => {
        expect(normalizeOutletSearch({ page: "0", take: "9999", type: "WHOLESALE", sortBy: "created_at", sortOrder: "up" })).toEqual(
            DEFAULTS,
        );
        expect(normalizeOutletSearch({ page: "2", sortBy: "created_at" })).toMatchObject({ page: 2, sortBy: "updated_at" });
    });

    it("drops an unknown key and a non-object input", () => {
        expect(normalizeOutletSearch({ trash: "true", updated_since: "2026-01-01" })).toEqual(DEFAULTS);
        expect(normalizeOutletSearch("x")).toEqual(DEFAULTS);
        expect(normalizeOutletSearch([1])).toEqual(DEFAULTS);
    });

    it("treats a blank search as absent", () => {
        expect(normalizeOutletSearch({ search: "   " })).toEqual(DEFAULTS);
    });
});

describe("toListParams", () => {
    it("leaves absent search and type out", () => {
        expect(toListParams({ page: 2, take: 10, search: undefined, type: undefined, sortBy: "name", sortOrder: "asc" })).toEqual({
            page: 2,
            take: 10,
            sortBy: "name",
            sortOrder: "asc",
        });
    });

    it("keeps search and type when set", () => {
        expect(toListParams({ page: 1, take: 25, search: "mall", type: "ONLINE", ...DEFAULT_SORT })).toEqual({
            page: 1,
            take: 25,
            search: "mall",
            type: "ONLINE",
            sortBy: "updated_at",
            sortOrder: "desc",
        });
    });
});

describe("hasActiveCriteria", () => {
    it("is false for the defaults, and page and take do not count", () => {
        expect(hasActiveCriteria({ page: 4, take: 100, ...DEFAULT_SORT })).toBe(false);
    });

    it("is true for a search, a type, or a non-default sort", () => {
        expect(hasActiveCriteria({ search: "x" })).toBe(true);
        expect(hasActiveCriteria({ type: "RETAIL" })).toBe(true);
        expect(hasActiveCriteria({ sortBy: "code" })).toBe(true);
        expect(hasActiveCriteria({ sortOrder: "asc" })).toBe(true);
    });
});

describe("nextSort (header click)", () => {
    it("sorts a new column ascending (AC11)", () => {
        expect(nextSort({ sortBy: "updated_at", sortOrder: "desc" }, "code")).toEqual({ sortBy: "code", sortOrder: "asc" });
        expect(nextSort({ sortBy: "name", sortOrder: "desc" }, "type")).toEqual({ sortBy: "type", sortOrder: "asc" });
    });

    it("flips the order of the active column", () => {
        expect(nextSort({ sortBy: "name", sortOrder: "asc" }, "name")).toEqual({ sortBy: "name", sortOrder: "desc" });
        expect(nextSort({ sortBy: "name", sortOrder: "desc" }, "name")).toEqual({ sortBy: "name", sortOrder: "asc" });
    });

    it("ignores a column that is not a sort key", () => {
        expect(nextSort({ sortBy: "code", sortOrder: "asc" }, "phone")).toBeUndefined();
        expect(nextSort({ sortBy: "code", sortOrder: "asc" }, "created_at")).toBeUndefined();
    });
});

describe("type filter options and labels", () => {
    it("lists Semua, Retail, Online, and Pop-up", () => {
        expect(OUTLET_TYPE_FILTER_OPTIONS).toEqual([
            { value: undefined, label: "Semua" },
            { value: "RETAIL", label: "Retail" },
            { value: "ONLINE", label: "Online" },
            { value: "POPUP", label: "Pop-up" },
        ]);
    });

    it("labels every outlet type in Indonesian UI wording", () => {
        expect(OUTLET_TYPE_LABELS).toEqual({ RETAIL: "Retail", ONLINE: "Online", POPUP: "Pop-up" });
    });
});
