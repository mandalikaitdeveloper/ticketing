import { describe, expect, it } from "vitest";
import type { ResponseFgGroupingItemDTO } from "@ticketing/shared/fg-grouping/fg-grouping.schema";
import {
    UNGROUPED_LABEL,
    groupTitle,
    hasActiveCriteria,
    isTruncated,
    normalizeFgGroupingSearch,
    toListParams,
} from "@/features/fg-grouping/fg-grouping.utils";
import { fgGroupingRoleLabel, fgGroupingStatusLabel } from "@/features/fg-grouping/fg-grouping.labels";

const group = (overrides: Partial<ResponseFgGroupingItemDTO> = {}): ResponseFgGroupingItemDTO => ({
    kind: "GROUP",
    id: "5b0f6a5e-37c1-4a53-9d63-7c6f5f1b6f10",
    name: "Alpha",
    member_count: 3,
    members: [],
    ...overrides,
});

describe("normalizeFgGroupingSearch", () => {
    it("defaults page 1 and take 25", () => {
        expect(normalizeFgGroupingSearch({})).toEqual({ page: 1, take: 25, search: undefined });
    });

    it("keeps valid values, trims the search, and reads a numeric search as text", () => {
        expect(normalizeFgGroupingSearch({ page: "3", take: "100", search: "  rose  " })).toEqual({
            page: 3,
            take: 100,
            search: "rose",
        });
        expect(normalizeFgGroupingSearch({ search: 1001 })).toMatchObject({ search: "1001" });
    });

    it("falls back to the default of each invalid value and never throws", () => {
        expect(normalizeFgGroupingSearch({ take: 101 })).toMatchObject({ page: 1, take: 25 });
        expect(normalizeFgGroupingSearch({ take: 0 })).toMatchObject({ take: 25 });
        expect(normalizeFgGroupingSearch({ page: 0, take: 50, search: "rose" })).toEqual({
            page: 1,
            take: 50,
            search: "rose",
        });
        expect(normalizeFgGroupingSearch({ search: "x".repeat(101) })).toEqual({ page: 1, take: 25 });
        expect(normalizeFgGroupingSearch(null)).toEqual({ page: 1, take: 25, search: undefined });
    });

    it("drops the offset overflow page and any unknown key", () => {
        expect(normalizeFgGroupingSearch({ page: 2147483647, take: 100 })).toMatchObject({ page: 1, take: 100 });
        expect(normalizeFgGroupingSearch({ sortBy: "name", trash: "true" })).toEqual({
            page: 1,
            take: 25,
            search: undefined,
        });
    });
});

describe("toListParams and hasActiveCriteria", () => {
    it("leaves an absent search out of the query", () => {
        expect(toListParams({ page: 2, take: 50, search: undefined })).toEqual({ page: 2, take: 50 });
        expect(Object.keys(toListParams({ page: 2, take: 50, search: undefined }))).toEqual(["page", "take"]);
        expect(toListParams({ page: 1, take: 25, search: "rose" })).toEqual({ page: 1, take: 25, search: "rose" });
    });

    it("counts only the search as a criterion", () => {
        expect(hasActiveCriteria({ page: 3, take: 100 })).toBe(false);
        expect(hasActiveCriteria({ page: 1, take: 25, search: "rose" })).toBe(true);
    });
});

describe("group display", () => {
    it("titles a group by name and the ungrouped section Belum Dikelompokkan", () => {
        expect(UNGROUPED_LABEL).toBe("Belum Dikelompokkan");
        expect(groupTitle(group())).toBe("Alpha");
        expect(groupTitle(group({ kind: "UNGROUPED", id: null, name: null }))).toBe("Belum Dikelompokkan");
    });

    it("reports truncation only when member_count exceeds the members sent (AC18)", () => {
        expect(isTruncated(group({ member_count: 612, members: [] }))).toBe(true);
        const member = { slug: "a", code: "A", name: "A", role: null, status: "ACTIVE" } as const;
        expect(isTruncated(group({ member_count: 1, members: [member] }))).toBe(false);
    });
});

describe("labels", () => {
    it("keeps the ERP role terms and a dash for no role (README Clarifications)", () => {
        expect(fgGroupingRoleLabel("MAIN_BOTTLE")).toBe("Main Bottle");
        expect(fgGroupingRoleLabel("VIAL")).toBe("Vial");
        expect(fgGroupingRoleLabel("ATOMIZER")).toBe("Atomizer");
        expect(fgGroupingRoleLabel("SINGLE")).toBe("Single");
        expect(fgGroupingRoleLabel(null)).toBe("-");
    });

    it("labels a status like Daftar Produk and keeps an unknown ERP text", () => {
        expect(fgGroupingStatusLabel("ACTIVE")).toEqual({ label: "Aktif", tone: "success" });
        expect(fgGroupingStatusLabel("DISCONTINUE")).toEqual({ label: "Discontinue", tone: "destructive" });
        expect(fgGroupingStatusLabel("SEASONAL")).toEqual({ label: "SEASONAL", tone: "secondary" });
    });
});
