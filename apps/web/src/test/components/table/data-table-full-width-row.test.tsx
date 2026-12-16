/** @vitest-environment jsdom */
import { render, screen, waitFor } from "@testing-library/react";
import type { DataTableColumnDef } from "@/components/ui/table/table-features";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { DataTable } from "@/components/ui/table/data";

// Plan amendment A1: the optional `renderFullWidthRow` prop of DataTable.
type Row = { code: string; name: string; section?: string };

const columns: DataTableColumnDef<Row>[] = [
    { accessorKey: "code", header: "Kode", cell: ({ row }) => row.original.code },
    { accessorKey: "name", header: "Nama", cell: ({ row }) => row.original.name },
    { id: "extra", header: "Lain", cell: () => "x" },
];

const fullWidth = (row: Row) => (row.section === undefined ? undefined : <strong>{row.section}</strong>);

const data: Row[] = [
    { code: "", name: "", section: "Alpha" },
    { code: "FG-1", name: "Satu" },
    { code: "FG-2", name: "Dua" },
];

const view = (rows: Row[], extra: Partial<Parameters<typeof DataTable<Row>>[0]> = {}) => (
    <DataTable tableId="full-width" columns={columns} data={rows} page={1} pageSize={25} total={rows.length}
        onPageChange={() => {}} onPageSizeChange={() => {}} enableReorder={false} persistState={false}
        virtualize={false} {...extra} />
);

describe("DataTable renderFullWidthRow", () => {
    beforeEach(() => window.localStorage.clear());

    test("renders one cell with colSpan = visible column count for a row that returns content", () => {
        render(view(data, { renderFullWidthRow: fullWidth }));
        const label = screen.getByText("Alpha");
        const cell = label.closest("td");
        expect(cell?.getAttribute("colspan")).toBe("3");
        expect(cell?.closest("tr")?.querySelectorAll("td")).toHaveLength(1);
    });

    test("keeps the content at the left edge on horizontal scroll with a sticky wrapper", () => {
        render(view(data, { renderFullWidthRow: fullWidth }));
        const wrapper = screen.getByText("Alpha").parentElement as HTMLElement;
        expect(wrapper.className).toContain("sticky");
        expect(wrapper.className).toContain("left-0");
    });

    test("leaves every other row as a normal row with one cell per column", () => {
        render(view(data, { renderFullWidthRow: fullWidth }));
        const body = screen.getByRole("table").querySelectorAll("tbody tr");
        expect(body).toHaveLength(3);
        expect(body[1]!.querySelectorAll("td")).toHaveLength(3);
        expect(screen.getByRole("cell", { name: "FG-1" })).toBeTruthy();
    });

    test("counts only the visible columns", () => {
        const hidden = columns.map((column) => (column.id === "extra" ? { ...column, meta: { label: "Lain" } } : column));
        render(view(data, { renderFullWidthRow: fullWidth, state: { columnVisibility: { extra: false } }, onColumnVisibilityChange: () => {}, columns: hidden }));
        expect(screen.getByText("Alpha").closest("td")?.getAttribute("colspan")).toBe("2");
    });

    test("changes nothing without the prop", () => {
        render(view(data.slice(1)));
        const cells = screen.getByRole("table").querySelectorAll("tbody td");
        expect(cells).toHaveLength(6);
        for (const cell of cells) expect(cell.getAttribute("colspan")).toBeNull();
    });
});

describe("DataTable renderFullWidthRow with virtualization", () => {
    const many: Row[] = Array.from({ length: 500 }, (_, index) =>
        index % 50 === 0 ? { code: "", name: "", section: `Grup ${index}` } : { code: `FG${index}`, name: `Parfum ${index}` },
    );

    afterEach(() => vi.restoreAllMocks());

    beforeEach(() => {
        window.localStorage.clear();
        // jsdom has no layout; give the scroll container a 600px viewport.
        vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(600);
        vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(800);
    });

    test("still renders only the rows inside the viewport and keeps full-width rows measured", async () => {
        render(view(many, { renderFullWidthRow: fullWidth, virtualize: true, pageSize: 500 }));
        await waitFor(() => expect(screen.getByText("Grup 0")).toBeTruthy());
        const bodyRows = screen.getByRole("table").querySelectorAll("tbody tr:not([aria-hidden])");
        expect(bodyRows.length).toBeLessThan(60);
        expect(screen.queryByText("Grup 450")).toBeNull();
        const fullRow = screen.getByText("Grup 0").closest("tr");
        expect(fullRow?.getAttribute("data-index")).toBe("0");
    });
});
