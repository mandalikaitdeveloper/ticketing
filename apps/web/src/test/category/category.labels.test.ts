import { describe, expect, test } from "vitest";
import { CategorySearchSchema, categoryStatusCounts, filterCategoriesByStatus } from "@/features/category/category.labels";

const items = [
    { id: "1", name: "A", sort_order: 1, is_active: true },
    { id: "2", name: "B", sort_order: 2, is_active: false },
    { id: "3", name: "C", sort_order: 3, is_active: true },
];

describe("filterCategoriesByStatus", () => {
    test("keeps the order of the answer in every tab", () => {
        expect(filterCategoriesByStatus(items, "all").map((item) => item.id)).toEqual(["1", "2", "3"]);
        expect(filterCategoriesByStatus(items, "active").map((item) => item.id)).toEqual(["1", "3"]);
        expect(filterCategoriesByStatus(items, "inactive").map((item) => item.id)).toEqual(["2"]);
    });
});

describe("categoryStatusCounts", () => {
    test("counts each tab from the one read", () => {
        expect(categoryStatusCounts(items)).toEqual({ all: 3, active: 2, inactive: 1 });
        expect(categoryStatusCounts([])).toEqual({ all: 0, active: 0, inactive: 0 });
    });
});

describe("CategorySearchSchema", () => {
    test("takes a known status and drops an unknown one", () => {
        expect(CategorySearchSchema.parse({ status: "inactive" })).toEqual({ status: "inactive" });
        expect(CategorySearchSchema.parse({ status: "zzz" })).toEqual({});
        expect(CategorySearchSchema.parse({})).toEqual({});
    });
});
