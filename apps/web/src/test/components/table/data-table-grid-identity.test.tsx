/** @vitest-environment jsdom */
import { render, renderHook, screen } from "@testing-library/react";
import { useTable, type ColumnOrderState } from "@tanstack/react-table";
import { expect, test } from "vitest";
import { leafColumnIds } from "@/components/ui/table/column-pinning";
import { DataTableGrid } from "@/components/ui/table/data-table-grid";
import { dataTableFeatures, type DataTableColumnDef } from "@/components/ui/table/table-features";

type Row = { a: string };
const columns: DataTableColumnDef<Row>[] = [
    { id: "a", header: "A", cell: () => "1" },
    { id: "b", header: "B", cell: () => "2" },
    { id: "c", header: "C", cell: () => "3" },
];

function Grid({ order }: { order: ColumnOrderState }) {
    const table = useTable({ features: dataTableFeatures, data: [{ a: "x" }], columns, state: { columnOrder: order } });
    return <DataTableGrid table={table} columnOrder={order} enableReorder setColumnOrder={() => {}} />;
}

test("a column order swap keeps the same header DOM nodes, so a running drag keeps its element", () => {
    const view = render(<Grid order={["a", "b", "c"]} />);
    const before = screen.getByRole("columnheader", { name: "A" });
    view.rerender(<Grid order={["b", "a", "c"]} />);
    expect(screen.getAllByRole("columnheader").map((cell) => cell.textContent)).toEqual(["B", "A", "C"]);
    expect(screen.getByRole("columnheader", { name: "A" })).toBe(before);
});

// `leafColumnIds` runs before the table hook in `DataTable`; it must equal the table's own leaf order (ADR 0010).
type Item = { code: string; stock: { qty: number }; name: string };
const grouped: DataTableColumnDef<Item>[] = [
    { id: "select", header: () => null },
    { accessorKey: "code", header: "Kode" },
    { id: "detail", header: "Detail", columns: [{ accessorKey: "name", header: "Nama" }, { accessorKey: "stock.qty", header: "Qty" }] },
    { header: "Catatan", accessorFn: (row) => row.name },
];

test.each<[string, ColumnOrderState]>([
    ["no column order", []],
    ["a changed column order", ["stock_qty", "Catatan", "code"]],
    ["an order with unknown and repeated ids", ["name", "deleted", "name", "select"]],
])("leaf column ids equal getAllLeafColumns() with %s", (_, order) => {
    const { result } = renderHook(() => useTable({ features: dataTableFeatures, data: [], columns: grouped, state: { columnOrder: order } }));

    expect(leafColumnIds(grouped, order)).toEqual(result.current.getAllLeafColumns().map((column) => column.id));
});
