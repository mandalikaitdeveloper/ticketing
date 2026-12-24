/** @vitest-environment jsdom */
import { act, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { DataTable } from "@/components/ui/table/data";
import type { DataTableColumnDef } from "@/components/ui/table/table-features";

afterEach(() => vi.unstubAllGlobals());

test("moves low-priority columns into ordered description pairs until the table is wide enough", () => {
    const observers = new Map<ResizeObserver, ResizeObserverCallback>();
    vi.stubGlobal("ResizeObserver", class {
        constructor(callback: ResizeObserverCallback) { observers.set(this, callback); }
        observe() {}
        unobserve() {}
        disconnect() { observers.delete(this); }
    });
    const columns: DataTableColumnDef<{ code: string; name?: string; date: string }>[] = [
        { accessorKey: "code", header: "Kode" },
        { accessorKey: "name", header: "Nama", meta: { popIn: true } },
        { accessorKey: "date", header: "Tanggal", meta: { popIn: true, date: true } },
    ];
    render(<DataTable columns={columns} data={[{ code: "A", name: "Rina", date: "24 Des" }, { code: "B", date: "25 Des" }]}
        page={1} pageSize={20} total={2} onPageChange={vi.fn()} onPageSizeChange={vi.fn()}
        persistState={false} virtualize={false} popInThreshold={800} />);
    const table = screen.getByRole("table");
    const container = table.parentElement!;
    const resize = (width: number) => act(() => {
        const entry: ResizeObserverEntry = {
            target: container, contentRect: new DOMRect(0, 0, width),
            borderBoxSize: [], contentBoxSize: [], devicePixelContentBoxSize: [],
        };
        [...observers].forEach(([observer, callback]) => callback([entry], observer));
    });
    const headers = () => screen.getAllByRole("columnheader").map((header) => header.textContent);
    const pairs = () => [...table.querySelectorAll("tbody tr dl")].map((list) =>
        [...list.querySelectorAll("dt, dd")].map((part) => part.textContent?.replace(/^: | · $/g, "")),
    );

    expect(headers()).toEqual(["Kode"]);
    resize(799);
    expect(headers()).toEqual(["Kode"]);
    expect(pairs()).toEqual([["Nama", "Rina", "Tanggal", "24 Des"], ["Tanggal", "25 Des"]]);
    for (const label of table.querySelectorAll("tbody dl dt")) {
        expect(label.classList.contains("font-semibold")).toBe(false);
        expect(label.classList.contains("text-muted-foreground")).toBe(true);
    }
    expect(table.querySelector("dd.tabular-nums")?.textContent).toContain("24 Des");
    const lists = [...table.querySelectorAll("tbody tr dl")];
    expect(lists.map((list) => list.textContent)).toEqual(["Nama: Rina · Tanggal: 24 Des", "Tanggal: 25 Des"]);
    const groups = [...table.querySelectorAll("tbody dl > div")];
    expect(groups.map((group) => [...group.children].map((child) => child.tagName)))
        .toEqual([["DT", "DD"], ["DT", "DD"], ["DT", "DD"]]);
    const separators = [...table.querySelectorAll("tbody dl span")].filter((span) => span.textContent === " · ");
    expect(separators.map((separator) => separator.getAttribute("aria-hidden"))).toEqual(["true"]);
    resize(801);
    expect(headers()).toEqual(["Kode", "Nama", "Tanggal"]);
    expect(pairs()).toEqual([]);
    expect(screen.getByRole("columnheader", { name: "Tanggal" }).querySelector(".justify-end")).toBeTruthy();
    expect([...screen.getByRole("cell", { name: "24 Des" }).classList]).toEqual(expect.arrayContaining(["text-right", "tabular-nums"]));
});
