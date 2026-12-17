import { describe, expect, test } from "vitest";
import {
    CategoryCreateFormSchema, CategoryEditFormSchema, toCategoryCreateRequest, toCategoryEditFormValues, toCategoryUpdateRequest,
} from "@/features/category/category-form.schema";

const messageAt = (result: { success: boolean; error?: { issues: Array<{ path: PropertyKey[]; message: string }> } }, path: string) =>
    result.error?.issues.find((issue) => issue.path.join(".") === path)?.message;

describe("CategoryCreateFormSchema", () => {
    test("accepts a name with an empty Urutan", () => {
        expect(CategoryCreateFormSchema.safeParse({ name: "Jaringan", sort_order: "" }).success).toBe(true);
    });

    test("a blank name uses the shared message", () => {
        expect(messageAt(CategoryCreateFormSchema.safeParse({ name: "  ", sort_order: "" }), "name")).toBe("Nama Kategori wajib diisi.");
    });

    test.each(["0", "1000", "1.5", "abc", "-3"])("Urutan %s is refused with the shared range message", (value) => {
        expect(messageAt(CategoryCreateFormSchema.safeParse({ name: "A", sort_order: value }), "sort_order")).toBe("Isi Urutan antara 1 dan 999.");
    });

    test.each(["1", "999", " 20 "])("Urutan %s is accepted", (value) => {
        expect(CategoryCreateFormSchema.safeParse({ name: "A", sort_order: value }).success).toBe(true);
    });
});

describe("toCategoryCreateRequest", () => {
    test("AC3: an empty Urutan sends no sort_order", () => {
        const values = CategoryCreateFormSchema.parse({ name: " Jaringan ", sort_order: "" });
        const request = toCategoryCreateRequest(values);
        expect(request).toEqual({ name: "Jaringan" });
        expect("sort_order" in request).toBe(false);
    });

    test("a filled Urutan is sent as a number", () => {
        const values = CategoryCreateFormSchema.parse({ name: "Jaringan", sort_order: "5" });
        expect(toCategoryCreateRequest(values)).toEqual({ name: "Jaringan", sort_order: 5 });
    });
});

describe("CategoryEditFormSchema", () => {
    test("Urutan is required", () => {
        expect(messageAt(CategoryEditFormSchema.safeParse({ name: "A", sort_order: "" }), "sort_order")).toBe("Isi Urutan antara 1 dan 999.");
    });
});

describe("edit values and the update request", () => {
    const item = { id: "x", name: "Jaringan", sort_order: 3, is_active: true };

    test("prefills the name and the Urutan as text", () => {
        expect(toCategoryEditFormValues(item)).toEqual({ name: "Jaringan", sort_order: "3" });
    });

    test("sends only the changed fields", () => {
        const parse = (v: { name: string; sort_order: string }) => CategoryEditFormSchema.parse(v);
        expect(toCategoryUpdateRequest(parse({ name: "Jaringan 2", sort_order: "3" }), item)).toEqual({ name: "Jaringan 2" });
        expect(toCategoryUpdateRequest(parse({ name: "Jaringan", sort_order: "4" }), item)).toEqual({ sort_order: 4 });
        expect(toCategoryUpdateRequest(parse({ name: "B", sort_order: "9" }), item)).toEqual({ name: "B", sort_order: 9 });
    });

    test("no change gives an empty request", () => {
        expect(toCategoryUpdateRequest(CategoryEditFormSchema.parse({ name: " Jaringan ", sort_order: "3" }), item)).toEqual({});
    });
});
