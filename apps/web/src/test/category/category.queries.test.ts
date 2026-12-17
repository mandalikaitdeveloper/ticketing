import { describe, expect, test } from "vitest";
import { categoryQueries } from "@/features/category/category.queries";

describe("categoryQueries", () => {
    test("the settings list key is namespaced", () => {
        expect(categoryQueries.list().queryKey).toEqual(["category", "list"]);
    });

    test("the list data stays fresh for 30 seconds", () => {
        expect(categoryQueries.list().staleTime).toBe(30_000);
    });
});
