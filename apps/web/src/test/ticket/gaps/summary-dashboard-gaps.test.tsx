/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import type { AnchorHTMLAttributes } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ResponseTicketStatusCountsDTO } from "@ticketing/shared/ticket/summary/summary.schema";
import { DashboardPage } from "@/features/ticket/dashboard/components/dashboard-page";
import { StatusCountCard } from "@/features/ticket/summary/components/status-count-card";
import * as dashboardService from "@/features/ticket/dashboard/dashboard.service";
import { formatAverage } from "@/features/ticket/dashboard/dashboard.utils";
import * as summaryService from "@/features/ticket/summary/summary.service";
import { ApiClientError } from "@/lib/api";

vi.mock("@tanstack/react-router", () => ({
    Link: ({ to, params: _p, search: _s, ...props }: AnchorHTMLAttributes<HTMLAnchorElement> & { to: string; params?: unknown; search?: unknown }) => <a href={to} {...props} />,
}));
vi.mock("@/components/providers/page-title", () => ({ usePageTitle: vi.fn() }));
vi.mock("@/features/ticket/summary/summary.service", () => ({
    counters: vi.fn(), statusCounts: vi.fn(), priorityCounts: vi.fn(), categoryCounts: vi.fn(), resolutionTime: vi.fn(),
}));
vi.mock("@/features/ticket/dashboard/dashboard.service", () => ({ late: vi.fn(), workload: vi.fn(), firstResponse: vi.fn() }));
afterEach(() => { cleanup(); vi.resetAllMocks(); });

const generated_at = new Date("2027-01-18T03:00:00Z");
const ok = <T,>(data: T) => ({ data, isError: false, isFetching: false, refetch: vi.fn() });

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
    // AC25 as written (the S12 cards without S7, no empty place for S7) cannot be reached in this build: S7 is merged and the page always
    // renders its four cards. This test proves the nearest reachable part: when every S7 service fails, the three S12 tiles keep their data.
    it("AC25 (nearest reachable case): when every S7 summary service fails, the three S12 tiles still show their data", async () => {
        vi.mocked(summaryService.statusCounts).mockRejectedValue(new ApiClientError(500, "x"));
        vi.mocked(summaryService.priorityCounts).mockRejectedValue(new ApiClientError(500, "x"));
        vi.mocked(summaryService.categoryCounts).mockRejectedValue(new ApiClientError(500, "x"));
        vi.mocked(summaryService.resolutionTime).mockRejectedValue(new ApiClientError(500, "x"));
        vi.mocked(dashboardService.late).mockResolvedValue({ count: 2, generated_at, items: [] });
        vi.mocked(dashboardService.workload).mockResolvedValue({
            generated_at, items: [{ person: { id: "s1", name: "Sari Wulandari" }, is_it_staff: true, open_count: 3, late_count: 1 }],
        });
        vi.mocked(dashboardService.firstResponse).mockResolvedValue({ average_minutes: 195, ticket_count: 2, period_start: generated_at, generated_at });
        render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><DashboardPage /></QueryClientProvider>);

        await waitFor(() => expect(screen.getAllByText("Data tidak dapat dimuat.")).toHaveLength(4));
        for (const name of ["LEWAT TARGET", "BEBAN KERJA STAF", "Rata-rata Respons Pertama"]) {
            expect(within(screen.getByRole("region", { name })).queryByText("Data tidak dapat dimuat.")).toBeNull();
        }
        expect(within(screen.getByRole("region", { name: "LEWAT TARGET" })).getByText("2")).toBeTruthy();
        const workload = screen.getByRole("region", { name: "BEBAN KERJA STAF" });
        await waitFor(() => expect(workload.textContent).toContain("3 tiket terbuka"));
        expect(workload.textContent).toContain("1 Staf IT");
        expect(await within(screen.getByRole("region", { name: "Rata-rata Respons Pertama" })).findByText(formatAverage(195))).toBeTruthy();
    });
});
