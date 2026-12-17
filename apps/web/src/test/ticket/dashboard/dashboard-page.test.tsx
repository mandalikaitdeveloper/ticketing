// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { AnchorHTMLAttributes } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DashboardPage } from "@/features/ticket/dashboard/components/dashboard-page";

const mocks = vi.hoisted(() => ({ summary: {} as Record<string, unknown>, dashboard: {} as Record<string, unknown> }));
vi.mock("@tanstack/react-router", () => ({
    Link: ({ to, params, search, ...props }: AnchorHTMLAttributes<HTMLAnchorElement> & { to: string; params?: Record<string, string>; search?: Record<string, string> }) => {
        const path = params ? to.replace("$number", params.number ?? "") : to;
        const query = search ? `?${new URLSearchParams(search).toString()}` : "";
        return <a href={path + query} {...props} />;
    },
}));
vi.mock("@/components/providers/page-title", () => ({ usePageTitle: vi.fn() }));
vi.mock("@/features/ticket/summary/use.summary", () => ({ useSummaryCards: () => mocks.summary }));
vi.mock("@/features/ticket/dashboard/use.dashboard", () => ({ useDashboardCards: () => mocks.dashboard }));
afterEach(cleanup);

const generated_at = new Date("2027-01-18T03:00:00Z");
const ok = <T,>(data: T) => ({ data, isError: false, isFetching: false, refetch: vi.fn() });

function arrange(overrides: Partial<Record<"late" | "workload" | "firstResponse", unknown>> = {}) {
    const reloadSummary = vi.fn().mockResolvedValue(undefined);
    const reloadDashboard = vi.fn().mockResolvedValue(undefined);
    mocks.summary = {
        status: ok({ items: [], total: 0, generated_at }), priority: ok({ items: [], total: 0, generated_at }),
        category: ok({ items: [], total: 0, generated_at }),
        resolution: ok({ overall: { average_minutes: null, ticket_count: 0 }, by_priority: [], period_start: generated_at, generated_at }),
        reload: reloadSummary,
    };
    mocks.dashboard = {
        late: ok({
            count: 7, generated_at,
            items: [{ number: 101, title: "<b>x</b>", target_at: new Date("2027-01-15T03:00:00Z"), late_minutes: 4320, assignee: { id: "p1", name: "Staf S1" } }],
        }),
        workload: ok({
            generated_at,
            items: [
                { person: { id: "p2", name: "Staf S2" }, is_it_staff: true, open_count: 3, late_count: 1 },
                { person: { id: "p3", name: "Budi" }, is_it_staff: false, open_count: 1, late_count: 0 },
            ],
        }),
        firstResponse: ok({ average_minutes: 195, ticket_count: 2, period_start: generated_at, generated_at }),
        reload: reloadDashboard,
        ...overrides,
    };
    return { reloadSummary, reloadDashboard };
}

describe("Dasbor IT page", () => {
    it("shows the header, the S7 row first, then the S12 tiles in order (BR2, AC1)", () => {
        arrange();
        render(<DashboardPage />);
        expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Dasbor IT");
        const labels = screen.getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent);
        expect(labels.slice(0, 4)).toEqual(["Jumlah per Status", "Jumlah per Prioritas", "Jumlah per Kategori", "Rata-rata Waktu Selesai"]);
        expect(labels.slice(4, 7)).toEqual(["LEWAT TARGET", "BEBAN KERJA STAF", "RATA-RATA RESPONS PERTAMA"]);
    });

    it("shows the late count and a late row that links to the ticket as text (AC5, AC9, AB8)", () => {
        arrange();
        render(<DashboardPage />);
        expect(within(screen.getByRole("region", { name: "LEWAT TARGET" })).getByText("7")).toBeTruthy();
        const link = screen.getByRole("link", { name: /TKT-101/ });
        expect(link.getAttribute("href")).toBe("/ticket/101");
        expect(link.textContent).toContain("<b>x</b>");
        expect(link.textContent).toContain("Staf S1");
        expect(link.textContent).toContain("15 Jan 2027, 10.00");
        expect(link.textContent).toContain("3 hari");
        expect(link.querySelector("b")).toBeNull();
    });

    it("gives the late list two thirds of the wide row (ui.md layout)", () => {
        arrange();
        render(<DashboardPage />);
        expect(screen.getByRole("region", { name: "Lewat Target" }).className).toContain("lg:col-span-2");
        expect(screen.getByRole("region", { name: "Beban Kerja Staf" }).className).not.toContain("lg:col-span-2");
    });

    it("shows the empty late text (AC8)", () => {
        arrange({ late: ok({ count: 0, items: [], generated_at }) });
        render(<DashboardPage />);
        expect(screen.getByText("Tidak ada tiket lewat target.")).toBeTruthy();
        expect(screen.getByText("Semua tiket Baru dan Diproses masih dalam target.")).toBeTruthy();
    });

    it("shows workload rows, the former-staff mark, and the staff link to the queue (AC10, AC12)", () => {
        arrange();
        render(<DashboardPage />);
        expect(screen.getByText("4 tiket terbuka")).toBeTruthy();
        expect(screen.getByText("1 Staf IT")).toBeTruthy();
        expect(screen.getByText("Bukan Staf IT lagi")).toBeTruthy();
        expect(screen.getByRole("link", { name: "Staf S2" }).getAttribute("href")).toBe("/ticket/assignment?view=assigned&assignee_id=p2");
    });

    it("shows the first-response average and 'Belum ada data' (AC13, AC16)", () => {
        arrange();
        const { unmount } = render(<DashboardPage />);
        expect(screen.getByText("3 jam 15 menit")).toBeTruthy();
        unmount();
        arrange({ firstResponse: ok({ average_minutes: null, ticket_count: 0, period_start: generated_at, generated_at }) });
        render(<DashboardPage />);
        expect(screen.getAllByText("Belum ada data").length).toBeGreaterThan(0);
    });

    it("'Muat Ulang' reloads the S7 and S12 cards (AC19)", async () => {
        const { reloadSummary, reloadDashboard } = arrange();
        render(<DashboardPage />);
        fireEvent.click(screen.getByRole("button", { name: "Muat Ulang" }));
        await waitFor(() => expect(reloadSummary).toHaveBeenCalledOnce());
        expect(reloadDashboard).toHaveBeenCalledOnce();
    });

    it("one failing S12 card shows its Alert and 'Coba Lagi' while the other cards keep data", () => {
        const retry = vi.fn();
        arrange({ workload: { data: undefined, isError: true, isFetching: false, refetch: retry } });
        render(<DashboardPage />);
        const alerts = screen.getAllByRole("alert");
        expect(alerts.length).toBeGreaterThan(0);
        fireEvent.click(within(alerts[0]!).getByRole("button", { name: "Coba Lagi" }));
        expect(retry).toHaveBeenCalledOnce();
        expect(screen.getByRole("link", { name: /TKT-101/ })).toBeTruthy();
    });
});
