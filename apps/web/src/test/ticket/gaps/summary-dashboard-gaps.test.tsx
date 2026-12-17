/** @vitest-environment jsdom */
import { cleanup, render, screen, within } from "@testing-library/react";
import type { AnchorHTMLAttributes } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ResponseTicketStatusCountsDTO } from "@ticketing/shared/ticket/summary/summary.schema";
import { DashboardPage } from "@/features/ticket/dashboard/components/dashboard-page";
import { StatusCountCard } from "@/features/ticket/summary/components/status-count-card";

const mocks = vi.hoisted(() => ({ summary: {} as Record<string, unknown>, dashboard: {} as Record<string, unknown> }));
vi.mock("@tanstack/react-router", () => ({
    Link: ({ to, params: _p, search: _s, ...props }: AnchorHTMLAttributes<HTMLAnchorElement> & { to: string; params?: unknown; search?: unknown }) => <a href={to} {...props} />,
}));
vi.mock("@/components/providers/page-title", () => ({ usePageTitle: vi.fn() }));
vi.mock("@/features/ticket/summary/use.summary", () => ({ useSummaryCards: () => mocks.summary }));
vi.mock("@/features/ticket/dashboard/use.dashboard", () => ({ useDashboardCards: () => mocks.dashboard }));
afterEach(cleanup);

const generated_at = new Date("2027-01-18T03:00:00Z");
const ok = <T,>(data: T) => ({ data, isError: false, isFetching: false, refetch: vi.fn() });
const failed = { data: undefined, isError: true, isFetching: false, refetch: vi.fn() };

const STATUSES = ["new", "in_progress", "waiting_requester", "resolved", "closed", "rejected", "cancelled"] as const;
const emptyStatus: ResponseTicketStatusCountsDTO = { total: 0, generated_at, items: STATUSES.map((status) => ({ status, count: 0 })) };

describe("ticket summary gaps", () => {
    it("AC15: with no ticket, Jumlah per Status shows 7 rows of 0 and Total 0, with no NaN bar", () => {
        const { container } = render(<StatusCountCard query={ok(emptyStatus)} />);
        const card = screen.getByRole("region", { name: "Jumlah per Status" });

        expect(within(card).getByText("Total 0")).toBeTruthy();
        const rows = within(card).getAllByRole("listitem");
        expect(rows).toHaveLength(7);
        for (const row of rows) expect(row.querySelector("span.tabular-nums")?.textContent).toBe("0");
        expect(rows.map((row) => row.firstElementChild?.firstElementChild?.textContent)).toEqual([
            "Baru", "Diproses", "Menunggu Pemohon", "Selesai", "Ditutup", "Ditolak", "Dibatalkan",
        ]);
        expect(container.innerHTML).not.toContain("NaN");
        expect(container.innerHTML).not.toContain("Infinity");
    });
});

describe("ticket dashboard gaps", () => {
    function arrange(summary: Record<string, unknown>) {
        mocks.summary = { ...summary, reload: vi.fn() };
        mocks.dashboard = {
            late: ok({ count: 2, generated_at, items: [] }),
            workload: ok({ generated_at, items: [] }),
            firstResponse: ok({ average_minutes: 195, ticket_count: 2, period_start: generated_at, generated_at }),
            reload: vi.fn(),
        };
    }

    it("AC25: when every S7 summary card fails, the three S12 tiles still show their data", () => {
        arrange({ status: failed, priority: failed, category: failed, resolution: failed });
        render(<DashboardPage />);

        for (const name of ["LEWAT TARGET", "BEBAN KERJA STAF", "Rata-rata Respons Pertama"]) {
            const tile = screen.getByRole("region", { name });
            expect(within(tile).queryByText("Data tidak dapat dimuat.")).toBeNull();
        }
        expect(within(screen.getByRole("region", { name: "LEWAT TARGET" })).getByText("2")).toBeTruthy();
        expect(screen.getAllByText("Data tidak dapat dimuat.")).toHaveLength(4);
    });
});
