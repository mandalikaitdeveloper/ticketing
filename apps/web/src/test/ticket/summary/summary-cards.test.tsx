// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { AnchorHTMLAttributes } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type {
    ResponseTicketCategoryCountsDTO, ResponseTicketPriorityCountsDTO, ResponseTicketResolutionTimeDTO,
    ResponseTicketStatusCountsDTO,
} from "@ticketing/shared/ticket/summary/summary.schema";
import { SummaryCards } from "@/features/ticket/summary/components/summary-cards";

vi.mock("@tanstack/react-router", () => ({
    Link: ({ to, params: _p, search: _s, ...props }: AnchorHTMLAttributes<HTMLAnchorElement> & { to: string; params?: unknown; search?: unknown }) => <a href={to} {...props} />,
}));
afterEach(cleanup);

const generated_at = new Date("2027-01-18T03:00:00Z");
const ok = <T,>(data: T) => ({ data, isError: false, isFetching: false, refetch: vi.fn() });
const pending = { data: undefined, isError: false, isFetching: true, refetch: vi.fn() };

const status: ResponseTicketStatusCountsDTO = {
    total: 12, generated_at,
    items: [
        { status: "new", count: 3 }, { status: "in_progress", count: 3 }, { status: "waiting_requester", count: 1 },
        { status: "resolved", count: 2 }, { status: "closed", count: 1 }, { status: "rejected", count: 1 }, { status: "cancelled", count: 1 },
    ],
};
const priority: ResponseTicketPriorityCountsDTO = {
    total: 12, generated_at,
    items: [{ priority: "high", count: 3 }, { priority: "medium", count: 3 }, { priority: "low", count: 2 }, { priority: null, count: 4 }],
};
const category: ResponseTicketCategoryCountsDTO = {
    total: 12, generated_at,
    items: [
        { category: { id: "c1", name: "Jaringan", is_active: true }, count: 4 },
        { category: { id: "c2", name: "Printer lama", is_active: false }, count: 1 },
        { category: { id: "c3", name: "<b>x</b>", is_active: true }, count: 0 },
    ],
};
const resolution: ResponseTicketResolutionTimeDTO = {
    generated_at, period_start: new Date("2027-01-01T00:00:00Z"),
    overall: { average_minutes: 260, ticket_count: 3 },
    by_priority: [
        { priority: "high", average_minutes: 240, ticket_count: 1 },
        { priority: "medium", average_minutes: 270, ticket_count: 2 },
        { priority: "low", average_minutes: null, ticket_count: 0 },
    ],
};

const loaded = { status: ok(status), priority: ok(priority), category: ok(category), resolution: ok(resolution) };

describe("S7 summary cards", () => {
    it("shows the four cards in order with their labels (BR10, AC20)", () => {
        render(<SummaryCards cards={loaded} />);
        const labels = screen.getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent);
        expect(labels).toEqual(["Jumlah per Status", "Jumlah per Prioritas", "Jumlah per Kategori", "Rata-rata Waktu Selesai"]);
    });

    it("shows status rows with their totals (AC14) and the data time in Asia/Jakarta (AB7)", () => {
        render(<SummaryCards cards={loaded} />);
        const card = screen.getByRole("region", { name: "Jumlah per Status" });
        expect(within(card).getByText("Total 12")).toBeTruthy();
        expect(within(card).getAllByRole("listitem")).toHaveLength(7);
        expect(within(card).getByText("Menunggu Pemohon").parentElement?.textContent).toBe("Menunggu Pemohon1");
        expect(within(card).getByText("Data pukul 10.00")).toBeTruthy();
    });

    it("names priority null 'Belum Ditetapkan' (AC16)", () => {
        render(<SummaryCards cards={loaded} />);
        const card = screen.getByRole("region", { name: "Jumlah per Prioritas" });
        expect(within(card).getByText("Belum Ditetapkan").parentElement?.textContent).toBe("Belum Ditetapkan4");
    });

    it("marks an inactive category, keeps a zero row, and renders a name as text (AC17, AB8)", () => {
        render(<SummaryCards cards={loaded} />);
        const card = screen.getByRole("region", { name: "Jumlah per Kategori" });
        expect(within(card).getByText("Nonaktif")).toBeTruthy();
        expect(within(card).getByText("<b>x</b>")).toBeTruthy();
        expect(card.querySelector("b")).toBeNull();
    });

    it("shows 'Belum ada kategori.' for an empty category answer", () => {
        render(<SummaryCards cards={{ ...loaded, category: ok({ items: [], total: 0, generated_at }) }} />);
        expect(screen.getByText("Belum ada kategori.")).toBeTruthy();
    });

    it("shows the average and 'Belum ada data' per priority (AC24, AC31)", () => {
        render(<SummaryCards cards={loaded} />);
        const card = screen.getByRole("region", { name: "Rata-rata Waktu Selesai" });
        expect(within(card).getByText("4 jam 20 menit")).toBeTruthy();
        expect(within(card).getByText("4 jam 30 menit")).toBeTruthy();
        expect(within(card).getByText("Belum ada data")).toBeTruthy();
        expect(within(card).getByText(/Dari 3 tiket selesai, 30 hari terakhir/)).toBeTruthy();
    });

    it("shows a skeleton while loading", () => {
        render(<SummaryCards cards={{ ...loaded, status: pending }} />);
        expect(within(screen.getByRole("region", { name: "Jumlah per Status" })).getByTestId("card-skeleton")).toBeTruthy();
    });

    it("one failing card shows the Alert and its own retry while the others keep data (AC22)", () => {
        const retry = vi.fn();
        render(<SummaryCards cards={{ ...loaded, priority: { data: undefined, isError: true, isFetching: false, refetch: retry } }} />);
        const failed = screen.getByRole("region", { name: "Jumlah per Prioritas" });
        expect(within(failed).getByText("Data tidak dapat dimuat.")).toBeTruthy();
        fireEvent.click(within(failed).getByRole("button", { name: "Coba Lagi" }));
        expect(retry).toHaveBeenCalledOnce();
        expect(within(screen.getByRole("region", { name: "Jumlah per Status" })).getByText("Total 12")).toBeTruthy();
        expect(screen.getAllByRole("alert")).toHaveLength(1);
    });
});
