import { describe, expect, it } from "vitest";
import { ApiClientError } from "@/lib/api";
// N7: formatCoordinates and isNotFound moved to the shared detail-page helpers.
import { formatCoordinates, isNotFound } from "@/lib/detail-page";
import {
    DEFAULT_SORT,
    WAREHOUSE_SORT_OPTIONS,
    WAREHOUSE_TYPE_FILTER_OPTIONS,
    hasActiveCriteria,
    normalizeWarehouseSearch,
    sortOptionValue,
    sortFromOptionValue,
    toListParams,
} from "@/features/warehouse/warehouse.utils";

const DEFAULTS = { page: 1, take: 25, search: undefined, sortBy: "updated_at", sortOrder: "desc" };

describe("normalizeWarehouseSearch", () => {
    it("defaults page 1, take 25, and the updated_at desc sort", () => {
        expect(normalizeWarehouseSearch({})).toEqual(DEFAULTS);
        expect(normalizeWarehouseSearch(undefined)).toEqual(DEFAULTS);
    });

    it("parses every criterion together, from URL strings too", () => {
        expect(
            normalizeWarehouseSearch({
                page: "3",
                take: "50",
                search: " jakarta ",
                type: "RAW_MATERIAL",
                sortBy: "name",
                sortOrder: "asc",
            }),
        ).toEqual({ page: 3, take: 50, search: "jakarta", type: "RAW_MATERIAL", sortBy: "name", sortOrder: "asc" });
    });

    it("keeps a numeric search as text", () => {
        expect(normalizeWarehouseSearch({ search: 1001 })).toMatchObject({ search: "1001" });
    });

    it("maps an invalid value to its own default and keeps the valid keys", () => {
        expect(
            normalizeWarehouseSearch({
                page: 0,
                take: 501,
                type: "SCRAP",
                sortBy: "address",
                sortOrder: "up",
                search: "jakarta",
            }),
        ).toEqual({ ...DEFAULTS, search: "jakarta" });
        expect(normalizeWarehouseSearch({ page: "abc", take: "x" })).toEqual(DEFAULTS);
        expect(normalizeWarehouseSearch({ page: 2.5 })).toMatchObject({ page: 1 });
    });

    it("drops a search longer than 100 characters", () => {
        expect(normalizeWarehouseSearch({ search: "x".repeat(101), page: 2 })).toEqual({ ...DEFAULTS, page: 2 });
    });

    it("drops a blank search", () => {
        expect(normalizeWarehouseSearch({ search: "   " })).toEqual(DEFAULTS);
    });

    it("drops unknown keys, trash, and stock_role instead of rejecting the URL", () => {
        const parsed = normalizeWarehouseSearch({ trash: "true", stock_role: "STANDARD", cursor: "abc", type: "FINISH_GOODS" });
        expect(parsed).toEqual({ ...DEFAULTS, type: "FINISH_GOODS" });
        expect(parsed).not.toHaveProperty("trash");
        expect(parsed).not.toHaveProperty("stock_role");
        expect(parsed).not.toHaveProperty("cursor");
    });

    it("resets a page whose row offset exceeds int32 and keeps the other criteria", () => {
        expect(normalizeWarehouseSearch({ page: 4294969, take: 500, type: "RAW_MATERIAL" })).toEqual({
            ...DEFAULTS,
            take: 500,
            type: "RAW_MATERIAL",
        });
    });

    it("never throws for a non-object input", () => {
        for (const raw of [null, "x", 5, ["page"]]) expect(normalizeWarehouseSearch(raw)).toEqual(DEFAULTS);
    });
});

describe("toListParams and hasActiveCriteria", () => {
    it("leaves absent search and type out of the query", () => {
        const params = toListParams({ page: 2, take: 10, search: undefined, type: undefined, sortBy: "name", sortOrder: "asc" });
        expect(params).toEqual({ page: 2, take: 10, sortBy: "name", sortOrder: "asc" });
        expect(Object.keys(params)).toEqual(["page", "take", "sortBy", "sortOrder"]);
    });

    it("keeps search and type when set", () => {
        expect(
            toListParams({ page: 1, take: 25, search: "gudang", type: "FINISH_GOODS", ...DEFAULT_SORT }),
        ).toEqual({ page: 1, take: 25, search: "gudang", type: "FINISH_GOODS", sortBy: "updated_at", sortOrder: "desc" });
    });

    it("counts search, type, and a non-default sort; page and take never count", () => {
        expect(hasActiveCriteria({ page: 4, take: 100, ...DEFAULT_SORT })).toBe(false);
        expect(hasActiveCriteria({ ...DEFAULT_SORT, search: "a" })).toBe(true);
        expect(hasActiveCriteria({ ...DEFAULT_SORT, type: "RAW_MATERIAL" })).toBe(true);
        expect(hasActiveCriteria({ sortBy: "name", sortOrder: "asc" })).toBe(true);
        expect(hasActiveCriteria({ sortBy: "updated_at", sortOrder: "asc" })).toBe(true);
        expect(hasActiveCriteria({ sortBy: "created_at", sortOrder: "desc" })).toBe(true);
    });
});

describe("sort options", () => {
    it("lists the six options of ui.md in order, with the default third", () => {
        expect(WAREHOUSE_SORT_OPTIONS.map((option) => [option.label, option.sortBy, option.sortOrder])).toEqual([
            ["Nama (A-Z)", "name", "asc"],
            ["Nama (Z-A)", "name", "desc"],
            ["Terbaru Diperbarui", "updated_at", "desc"],
            ["Terlama Diperbarui", "updated_at", "asc"],
            ["Terbaru Dibuat", "created_at", "desc"],
            ["Terlama Dibuat", "created_at", "asc"],
        ]);
        expect(sortOptionValue(DEFAULT_SORT.sortBy, DEFAULT_SORT.sortOrder)).toBe(WAREHOUSE_SORT_OPTIONS[2].value);
    });

    it("round-trips a value to its sort pair and rejects an unknown value", () => {
        for (const option of WAREHOUSE_SORT_OPTIONS) {
            expect(sortFromOptionValue(option.value)).toEqual({ sortBy: option.sortBy, sortOrder: option.sortOrder });
        }
        expect(sortFromOptionValue("address:asc")).toBeUndefined();
        expect(sortFromOptionValue("")).toBeUndefined();
    });
});

describe("type filter options", () => {
    it("lists Semua, Finished Goods, and Raw Material", () => {
        expect(WAREHOUSE_TYPE_FILTER_OPTIONS).toEqual([
            { value: undefined, label: "Semua" },
            { value: "FINISH_GOODS", label: "Finished Goods" },
            { value: "RAW_MATERIAL", label: "Raw Material" },
        ]);
    });
});

describe("formatCoordinates", () => {
    it("joins latitude and longitude, and shows a dash when either is missing", () => {
        expect(formatCoordinates(-6.2, 106.8)).toBe("-6.2, 106.8");
        expect(formatCoordinates(null, 106.8)).toBe("-");
        expect(formatCoordinates(-6.2, null)).toBe("-");
        expect(formatCoordinates(null, null)).toBe("-");
    });
});

describe("isNotFound", () => {
    it("is true only for an API 404 or 422", () => {
        expect(isNotFound(new ApiClientError(404, "tidak ada"))).toBe(true);
        // An invalid slug gets 422 from the API validation (N1).
        expect(isNotFound(new ApiClientError(422, "slug tidak valid"))).toBe(true);
        expect(isNotFound(new ApiClientError(403, "dilarang"))).toBe(false);
        expect(isNotFound(new ApiClientError(502, "ERP"))).toBe(false);
        expect(isNotFound(new Error("404"))).toBe(false);
        expect(isNotFound(null)).toBe(false);
    });
});
