/** @vitest-environment jsdom */
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { SortableHeader } from "@/components/ui/table/sortable";

describe("SortableHeader", () => {
    it("matches the header cell typography and keeps the title case accessible name", () => {
        render(
            <SortableHeader label="Nama Outlet" sortKey="name" onSort={vi.fn()} />,
        );

        const button = screen.getByRole("button", { name: "Nama Outlet" });
        expect(button.className).toContain("uppercase");
        expect(button.className).toContain("tracking-wider");
    });
});
