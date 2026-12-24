/** @vitest-environment jsdom */
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { DataTablePagination } from "@/components/ui/table/data-table-pagination";

afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
});

describe("DataTablePagination", () => {
    it("shows a keyboard tooltip and sizes compact pager targets to 44px", async () => {
        vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
        render(<DataTablePagination page={2} take={25} total={120} onPageChange={vi.fn()} onPageSizeChange={vi.fn()} />);
        const next = screen.getByRole("button", { name: "Halaman berikutnya" });
        act(() => next.focus());
        expect(await screen.findByRole("tooltip", { name: "Halaman berikutnya" })).toBeTruthy();
        for (const button of screen.getAllByRole("button", { name: /^Halaman/ })) {
            expect(button.classList.contains("max-lg:size-11")).toBe(true);
        }
        expect(next.parentElement?.classList.contains("max-lg:gap-2")).toBe(true);
        const size = screen.getByRole("combobox", { name: "Jumlah baris per halaman" });
        expect(size.classList.contains("max-lg:min-h-11")).toBe(true);
        expect(size.classList.contains("max-lg:min-w-11")).toBe(true);
    });

    it("renders page info correctly when total > 0", () => {
        render(
            <DataTablePagination
                page={2}
                take={25}
                total={120}
                onPageChange={vi.fn()}
                onPageSizeChange={vi.fn()}
            />,
        );
        expect(screen.getByText("26-50")).toBeDefined();
        expect(screen.getByText("120")).toBeDefined();
    });

    it("renders 0-0 when total is 0 and disables navigation", () => {
        render(
            <DataTablePagination
                page={1}
                take={25}
                total={0}
                onPageChange={vi.fn()}
                onPageSizeChange={vi.fn()}
            />,
        );
        expect(screen.getByText("0-0")).toBeDefined();
        const buttons = screen.getAllByRole("button");
        expect(buttons.filter((b) => (b as HTMLButtonElement).disabled).length).toBeGreaterThanOrEqual(4);
    });

    it("invokes onPageChange when clicking next/prev buttons", () => {
        const onPageChange = vi.fn();
        render(
            <DataTablePagination
                page={2}
                take={25}
                total={120}
                onPageChange={onPageChange}
                onPageSizeChange={vi.fn()}
            />,
        );
        const buttons = screen.getAllByRole("button");
        // buttons[0]: first, buttons[1]: prev, buttons[2]: next, buttons[3]: last
        fireEvent.click(buttons[2]!);
        expect(onPageChange).toHaveBeenCalledWith(3);
    });
});
