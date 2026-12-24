/** @vitest-environment jsdom */
import { fireEvent, render, screen } from "@testing-library/react";
import type { DataTableColumnDef } from "@/components/ui/table/table-features";
import { beforeEach, describe, expect, test } from "vitest";
import { DataTable } from "@/components/ui/table/data";

type Row = { code: string; net_stock: number; in_qc: number };

const columns: DataTableColumnDef<Row>[] = [
    { accessorKey: "code", header: "Kode" },
    { id: "net_stock", accessorKey: "net_stock", header: () => <span>Net Stock</span>, meta: { label: "Net Stock" } },
    { id: "in_qc", accessorKey: "in_qc", header: () => <span>In QC</span> },
];
const data: Row[] = [{ code: "RM001", net_stock: 3, in_qc: 1 }];

const openSettings = async () => {
    render(
        <DataTable tableId="column-settings" columns={columns} data={data} page={1} pageSize={25} total={1}
            onPageChange={() => {}} onPageSizeChange={() => {}} />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Kolom" }));
    await screen.findByRole("button", { name: "Reset ke Default" });
};

describe("ColumnSettings labels", () => {
    beforeEach(() => localStorage.clear());

    test("a renderer header shows its meta.label, not the column id", async () => {
        await openSettings();
        expect(screen.getByRole("checkbox", { name: "Net Stock" })).toBeTruthy();
        expect(screen.queryByRole("checkbox", { name: "net_stock" })).toBeNull();
    });

    test("a string header stays the label", async () => {
        await openSettings();
        expect(screen.getByRole("checkbox", { name: "Kode" })).toBeTruthy();
    });

    test("a renderer header without meta.label falls back to the column id", async () => {
        await openSettings();
        expect(screen.getByRole("checkbox", { name: "in_qc" })).toBeTruthy();
    });
});


test("toggles user visibility for a column in the pop-in line", async () => {
    const responsiveColumns: DataTableColumnDef<Row>[] = [
        columns[0]!,
        { accessorKey: "net_stock", header: "Net Stock", meta: { popIn: true } },
    ];
    const view = render(<DataTable columns={responsiveColumns} data={data} page={1} pageSize={25} total={1}
        onPageChange={() => {}} onPageSizeChange={() => {}} persistState={false} popInThreshold={800} />);
    const popInLabel = () => view.container.querySelector("tbody dl dt")?.textContent;
    expect(popInLabel()).toBe("Net Stock");

    fireEvent.click(screen.getByRole("button", { name: "Kolom" }));
    const checkbox = await screen.findByRole("checkbox", { name: "Net Stock" });
    expect(checkbox.getAttribute("aria-checked")).toBe("true");
    fireEvent.click(checkbox);
    expect(checkbox.getAttribute("aria-checked")).toBe("false");
    expect(popInLabel()).toBeUndefined();
    fireEvent.click(checkbox);
    expect(checkbox.getAttribute("aria-checked")).toBe("true");
    expect(popInLabel()).toBe("Net Stock");
});
