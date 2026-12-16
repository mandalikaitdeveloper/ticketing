import { describe, expect, it } from "vitest";
import { z } from "zod";
import { ApiClientError } from "@/lib/api";
import { isAuthError, lastPage, normalizeSearchInput, outOfRangePage } from "@/lib/list-page";
import {
    GENDER_FILTER_OPTIONS,
    STATUS_FILTER_OPTIONS,
    categoryOptions,
    firstPageSearch,
    hasActiveCriteria,
    hasLegacyCursor,
    isInvalidSearch,
    normalizeListSearch,
    sizeOptions,
    toListParams,
} from "@/features/finished-goods/finished-goods.utils";

describe("normalizeSearchInput", () => {
    it("trims, bounds to 100 characters, and maps blank to absent", () => {
        expect(normalizeSearchInput("  FG  ")).toBe("FG");
        expect(normalizeSearchInput("x".repeat(120))).toBe("x".repeat(100));
        expect(normalizeSearchInput("   ")).toBeUndefined();
    });
});

describe("normalizeListSearch", () => {
    it("defaults page to 1 and take to 25", () => {
        expect(normalizeListSearch({})).toEqual({ page: 1, take: 25, search: undefined });
    });

    it("parses every criterion together", () => {
        expect(
            normalizeListSearch({
                page: 3,
                take: 50,
                search: " aurora ",
                category_slug: "eau-de-parfum",
                size: 100,
                status: "DISCONTINUE",
                gender: "WOMEN",
            }),
        ).toEqual({
            page: 3,
            take: 50,
            search: "aurora",
            category_slug: "eau-de-parfum",
            size: 100,
            status: "DISCONTINUE",
            gender: "WOMEN",
        });
    });

    it("drops a legacy cursor instead of rejecting the URL, and keeps the valid state", () => {
        expect(normalizeListSearch({ cursor: "YWJj", search: "FG", status: "ACTIVE", take: 50 })).toEqual({
            page: 1,
            take: 50,
            search: "FG",
            status: "ACTIVE",
        });
    });

    it("keeps a numeric-looking search and category slug the router parsed as numbers", () => {
        const parsed = normalizeListSearch({ search: 1001, category_slug: 2024 });
        expect(parsed.search).toBe("1001");
        expect(parsed.category_slug).toBe("2024");
    });

    it("still rejects an invalid value or an unknown key", () => {
        expect(() => normalizeListSearch({ take: 501 })).toThrow();
        expect(() => normalizeListSearch({ status: "DELETED" })).toThrow();
        expect(() => normalizeListSearch({ trash: "1" })).toThrow();
        expect(() => normalizeListSearch({ page: 0 })).toThrow();
    });
});

describe("hasLegacyCursor", () => {
    it("is true only when the raw search carries a cursor key", () => {
        expect(hasLegacyCursor({ cursor: "YWJj" })).toBe(true);
        expect(hasLegacyCursor({ cursor: undefined })).toBe(true);
        expect(hasLegacyCursor({ search: "FG" })).toBe(false);
        expect(hasLegacyCursor(null)).toBe(false);
        expect(hasLegacyCursor("cursor")).toBe(false);
    });
});

describe("firstPageSearch", () => {
    it("returns page 1 and keeps every valid criterion, dropping cursor and the old page", () => {
        expect(
            firstPageSearch({
                cursor: "YWJj",
                page: 7,
                take: 100,
                search: "FG",
                category_slug: "edp",
                size: 100,
                status: "DISCONTINUE",
                gender: "MEN",
            }),
        ).toEqual({
            page: 1,
            take: 100,
            search: "FG",
            category_slug: "edp",
            size: 100,
            status: "DISCONTINUE",
            gender: "MEN",
        });
    });

    it("drops only the invalid fields and keeps the rest", () => {
        expect(firstPageSearch({ take: 9999, status: "DELETED", search: "FG", gender: "WOMEN", foo: "x" })).toEqual({
            page: 1,
            search: "FG",
            gender: "WOMEN",
        });
    });

    it("returns page 1 alone for a non-object", () => {
        expect(firstPageSearch(undefined)).toEqual({ page: 1 });
        expect(firstPageSearch("x")).toEqual({ page: 1 });
    });
});

describe("isInvalidSearch", () => {
    const zodError = () => {
        const result = z.object({ take: z.number() }).safeParse({ take: "x" });
        if (result.success) throw new Error("expected a failure");
        return result.error;
    };

    it("recognizes a schema error, directly or as the cause of the router error", () => {
        expect(isInvalidSearch(zodError())).toBe(true);
        expect(isInvalidSearch(new Error("search failed", { cause: zodError() }))).toBe(true);
    });

    it("does not treat an API or unknown error as an invalid URL", () => {
        expect(isInvalidSearch(new ApiClientError(503, "x"))).toBe(false);
        expect(isInvalidSearch(new ApiClientError(422, "x", { code: "VALIDATION_ERROR", details: [] }))).toBe(false);
        expect(isInvalidSearch(new Error("boom"))).toBe(false);
        expect(isInvalidSearch(undefined)).toBe(false);
    });
});

describe("isAuthError", () => {
    it("is true only for an API 401 or 403", () => {
        expect(isAuthError(new ApiClientError(401, "x"))).toBe(true);
        expect(isAuthError(new ApiClientError(403, "x"))).toBe(true);
        expect(isAuthError(new ApiClientError(503, "x"))).toBe(false);
        expect(isAuthError(new Error("403"))).toBe(false);
        expect(isAuthError(null)).toBe(false);
    });
});

describe("lastPage and outOfRangePage", () => {
    it("computes the last page and never goes below 1", () => {
        expect(lastPage(63, 25)).toBe(3);
        expect(lastPage(50, 25)).toBe(2);
        expect(lastPage(0, 25)).toBe(1);
    });

    it("returns the last valid page for an empty page beyond the total (AC19)", () => {
        expect(outOfRangePage({ items: [], total: 20, page: 3, take: 25 })).toBe(1);
        expect(outOfRangePage({ items: [], total: 63, page: 9, take: 25 })).toBe(3);
    });

    it("returns page 1 when the total is zero on a later page", () => {
        expect(outOfRangePage({ items: [], total: 0, page: 4, take: 25 })).toBe(1);
    });

    it("returns null for a valid page, page 1, or a page with rows", () => {
        expect(outOfRangePage({ items: [], total: 0, page: 1, take: 25 })).toBeNull();
        expect(outOfRangePage({ items: [], total: 63, page: 3, take: 25 })).toBeNull();
        expect(outOfRangePage({ items: [{}], total: 63, page: 9, take: 25 })).toBeNull();
    });
});

describe("hasActiveCriteria and toListParams", () => {
    it("is true for search or any filter and false for page and take alone", () => {
        expect(hasActiveCriteria({ page: 2, take: 50 })).toBe(false);
        expect(hasActiveCriteria({ page: 1, take: 25, search: "FG" })).toBe(true);
        expect(hasActiveCriteria({ page: 1, take: 25, category_slug: "edp" })).toBe(true);
        expect(hasActiveCriteria({ page: 1, take: 25, size: 30 })).toBe(true);
        expect(hasActiveCriteria({ page: 1, take: 25, status: "ACTIVE" })).toBe(true);
        expect(hasActiveCriteria({ page: 1, take: 25, gender: "MEN" })).toBe(true);
    });

    it("builds the query without undefined keys", () => {
        expect(toListParams({ page: 2, take: 25, search: undefined, size: 30, status: undefined })).toEqual({
            page: 2,
            take: 25,
            size: 30,
        });
    });
});

describe("filter options", () => {
    const options = {
        categories: [
            { slug: "edp", name: "Eau de Parfum" },
            { slug: "edt", name: "Eau de Toilette" },
        ],
        sizes: [30, 100, 1000],
    };

    it("maps categories to name labels in the order received", () => {
        expect(categoryOptions(options, undefined)).toEqual([
            { value: "edp", label: "Eau de Parfum" },
            { value: "edt", label: "Eau de Toilette" },
        ]);
    });

    it("keeps a selected category outside the option page, with the slug as fallback label", () => {
        expect(categoryOptions(options, "old-line")).toEqual([
            { value: "old-line", label: "old-line" },
            { value: "edp", label: "Eau de Parfum" },
            { value: "edt", label: "Eau de Toilette" },
        ]);
    });

    it("keeps a selected category when the options failed or have not loaded", () => {
        expect(categoryOptions(undefined, "edp")).toEqual([{ value: "edp", label: "edp" }]);
        expect(categoryOptions(undefined, undefined)).toEqual([]);
    });

    it("does not duplicate a selected category that is in the options", () => {
        expect(categoryOptions(options, "edt")).toHaveLength(2);
    });

    it("maps sizes to formatted labels and keeps a selected size outside the options", () => {
        expect(sizeOptions(options, undefined).map((option) => option.value)).toEqual([30, 100, 1000]);
        expect(sizeOptions(options, undefined)[2].label).toBe("1.000");
        expect(sizeOptions(options, 75)).toEqual([
            { value: 75, label: "75" },
            { value: 30, label: "30" },
            { value: 100, label: "100" },
            { value: 1000, label: "1.000" },
        ]);
        expect(sizeOptions(undefined, 75)).toEqual([{ value: 75, label: "75" }]);
    });

    it("offers the five ERP statuses with Discontinue, and the three genders", () => {
        expect(STATUS_FILTER_OPTIONS).toEqual([
            { value: "PENDING", label: "Pending" },
            { value: "ACTIVE", label: "Aktif" },
            { value: "FAVOURITE", label: "Favorit" },
            { value: "DISCONTINUE", label: "Discontinue" },
            { value: "NEW_LAUNCHING", label: "New Launching" },
        ]);
        expect(GENDER_FILTER_OPTIONS.map((option) => option.value)).toEqual(["WOMEN", "MEN", "UNISEX"]);
    });
});
