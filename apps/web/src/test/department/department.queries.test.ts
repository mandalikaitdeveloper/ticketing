import { describe, expect, it } from "vitest";
import { DEPARTMENT_KEY, departmentQueries } from "@/features/department/department.queries";

describe("department queries", () => {
    it("keeps pages and filters in separate cache entries", () => {
        const first = { page: 1, take: 20 };
        const filtered = { page: 2, take: 20, search: "gudang" };

        expect(departmentQueries.list(first).queryKey).toEqual([DEPARTMENT_KEY, first]);
        expect(departmentQueries.list(filtered).queryKey).toEqual([DEPARTMENT_KEY, filtered]);
        expect(departmentQueries.list(first).staleTime).toBe(30_000);
    });
});
