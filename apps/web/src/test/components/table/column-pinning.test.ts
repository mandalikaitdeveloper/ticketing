import { describe, expect, test } from "vitest";
import { getPinOffsets, isPinPreference, leafColumnIds, normalizePinning } from "@/components/ui/table/column-pinning";

describe("column pinning state", () => {
    test.each([null, [], { start: "code", end: [] }, { start: [1], end: [] }, { start: [] }])("rejects malformed preferences %j", (value) => {
        expect(isPinPreference(value)).toBe(false);
    });
    test("accepts only string lists on both sides", () => {
        expect(isPinPreference({ start: ["code"], end: ["actions"] })).toBe(true);
    });
    test("normalizes duplicate, conflicting and removed pins in current order with selection first", () => {
        expect(normalizePinning({ start: ["name", "code", "code", "deleted"], end: ["name", "actions", "select"] }, ["code", "name", "actions"], true))
            .toEqual({ start: ["select", "code", "name"], end: ["actions"] });
    });
    test("keeps data pins but removes selection when multiselect is disabled", () => {
        expect(normalizePinning({ start: ["select", "code"] }, ["code"], false)).toEqual({ start: ["code"], end: [] });
    });
});

describe("measured pin offsets", () => {
    const pins = { start: ["select", "code", "name"], end: ["status", "actions"] };
    const widths = new Map([["select", 40], ["code", 90], ["name", 240], ["status", 100], ["actions", 80]]);
    test("sums actual widths from both edges", () => {
        const offsets = getPinOffsets(pins, [...widths.keys()], widths);
        expect(offsets.get("code")).toEqual({ side: "start", offset: 40 });
        expect(offsets.get("name")).toEqual({ side: "start", offset: 130 });
        expect(offsets.get("actions")).toEqual({ side: "end", offset: 0 });
        expect(offsets.get("status")).toEqual({ side: "end", offset: 80 });
    });
    test("hidden pins contribute no width and visible width changes are reflected", () => {
        expect(getPinOffsets(pins, ["select", "name", "status"], widths).get("name")?.offset).toBe(40);
        const resized = new Map(widths).set("code", 150);
        expect(getPinOffsets(pins, [...widths.keys()], resized).get("name")?.offset).toBe(190);
    });
    test("reordered pins recalculate offsets", () => {
        const reordered = normalizePinning(pins, ["name", "code", "actions", "status"], true);
        const offsets = getPinOffsets(reordered, [...widths.keys()], widths);
        expect(offsets.get("code")?.offset).toBe(280);
        expect(offsets.get("actions")?.offset).toBe(100);
    });
});

describe("leaf column ids", () => {
    type Row = { code: string; stock: { qty: number }; name: string };
    test("resolve ids like TanStack: id, else accessorKey with dots as underscores, else a string header", () => {
        expect(leafColumnIds<Row, unknown>([
            { id: "select", header: () => null },
            { accessorKey: "stock.qty", header: "Qty" },
            { header: "Nama", accessorFn: (row) => row.name },
        ], [])).toEqual(["select", "stock_qty", "Nama"]);
    });
    test("flatten group columns into their leaves in definition order", () => {
        expect(leafColumnIds<Row, unknown>([
            { accessorKey: "code", header: "Kode" },
            { id: "detail", header: "Detail", columns: [{ accessorKey: "name", header: "Nama" }, { accessorKey: "stock.qty", header: "Qty" }] },
        ], [])).toEqual(["code", "name", "stock_qty"]);
    });
    test("put the ids of the column order first and keep the other leaves in definition order", () => {
        const columns = [{ accessorKey: "code" }, { accessorKey: "name" }, { accessorKey: "stock.qty" }] as const;
        expect(leafColumnIds<Row, unknown>([...columns], ["stock_qty", "deleted", "code"])).toEqual(["stock_qty", "code", "name"]);
    });
});
