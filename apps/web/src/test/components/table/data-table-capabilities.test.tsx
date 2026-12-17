/** @vitest-environment jsdom */
import { fireEvent, render, screen } from "@testing-library/react";
import type { DataTableColumnDef } from "@/components/ui/table/table-features";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { DataTable } from "@/components/ui/table/data";

// Characterization of the optional DataTable capabilities that no screen uses yet
// (plan 2026-11-19-react-table-v9: AC4, AC5, AC9). They must pass unchanged on TanStack Table 9.
type Row = { code: string; name: string; qty: number };

const data: Row[] = [
    { code: "FG001", name: "Parfum A", qty: 3 },
    { code: "FG002", name: "Parfum B", qty: 1 },
];
const columns: DataTableColumnDef<Row>[] = [
    { accessorKey: "code", header: "Kode", footer: "Total" },
    { accessorKey: "name", header: "Nama" },
    { accessorKey: "qty", header: "Qty", meta: { getCellClassName: (row) => (row.qty > 2 ? "qty-high" : "qty-low") } },
];

type Options = Partial<Pick<Parameters<typeof DataTable<Row>>[0], "enableMultiSelect" | "renderSubComponent" | "showFooter" | "sorting" | "onSortingChange">>;
const view = (options: Options = {}, cols: DataTableColumnDef<Row>[] = columns) => (
    <DataTable tableId="caps" columns={cols} data={data} page={1} pageSize={25} total={data.length}
        onPageChange={() => {}} onPageSizeChange={() => {}} getRowId={(row) => row.code} virtualize={false}
        {...options} />
);
const selectAll = () => screen.getByRole("checkbox", { name: "Pilih semua" });
const rowBoxes = () => screen.getAllByRole("checkbox", { name: "Pilih baris" });

describe("DataTable optional capabilities", () => {
    beforeEach(() => localStorage.clear());

    test("the select-all checkbox is unchecked, indeterminate, then checked as page rows are selected (AC4)", () => {
        render(view({ enableMultiSelect: true }));
        expect(selectAll().getAttribute("aria-checked")).toBe("false");

        fireEvent.click(rowBoxes()[0]!);
        expect(selectAll().getAttribute("aria-checked")).toBe("mixed");

        fireEvent.click(rowBoxes()[1]!);
        expect(selectAll().getAttribute("aria-checked")).toBe("true");
    });

    test("the select-all checkbox selects and clears every row of the page (AC4)", () => {
        render(view({ enableMultiSelect: true }));

        fireEvent.click(selectAll());
        expect(rowBoxes().map((box) => box.getAttribute("aria-checked"))).toEqual(["true", "true"]);

        fireEvent.click(selectAll());
        expect(rowBoxes().map((box) => box.getAttribute("aria-checked"))).toEqual(["false", "false"]);
    });

    test("an expanded row renders its sub-row under it (AC5)", () => {
        const expandable: DataTableColumnDef<Row>[] = [
            { id: "expand", header: "", meta: { label: "Detail" }, cell: ({ row }) => <span role="button" tabIndex={0} onClick={row.getToggleExpandedHandler()}>Buka {row.original.code}</span> },
            ...columns,
        ];
        render(view({ renderSubComponent: (row) => <p>Detail {row.name}</p> }, expandable));
        expect(screen.queryByText("Detail Parfum A")).toBeNull();

        fireEvent.click(screen.getByText("Buka FG001"));

        expect(screen.getByText("Detail Parfum A")).toBeTruthy();
        expect(screen.queryByText("Detail Parfum B")).toBeNull();
    });

    test("showFooter renders the column footers (AC5)", () => {
        const hook = render(view());
        expect(screen.queryByText("Total")).toBeNull();

        hook.rerender(view({ showFooter: true }));

        expect(screen.getByText("Total").closest("tfoot")).not.toBeNull();
    });

    test("meta.getCellClassName adds its class to the cell (AC5)", () => {
        render(view());

        const cells = [...document.querySelectorAll<HTMLElement>('tbody td[data-column-id="qty"]')];

        expect(cells.map((cell) => ["qty-high", "qty-low"].find((name) => cell.classList.contains(name)))).toEqual(["qty-high", "qty-low"]);
    });

    test("a header click reports the column and the first sort direction of its value type (AC9)", () => {
        const onSortingChange = vi.fn();
        render(view({ onSortingChange }));

        fireEvent.click(screen.getByText("Kode"));
        fireEvent.click(screen.getByText("Qty"));

        expect(onSortingChange.mock.calls).toEqual([["code", false], ["qty", true]]);
    });

    test("a header click on the sorted column reports the next direction (AC9)", () => {
        const onSortingChange = vi.fn();
        render(view({ sorting: { id: "code", desc: false }, onSortingChange }));

        fireEvent.click(screen.getByText("Kode"));

        expect(onSortingChange.mock.calls).toEqual([["code", true]]);
    });
});
