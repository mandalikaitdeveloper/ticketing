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
// jsdom has no ResizeObserver (Recharts). It has no layout either: the tests read the text rows, not the SVG.
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
afterEach(cleanup);

const generated_at = new Date("2027-01-18T03:00:00Z");
const ok = <T,>(data: T) => ({ data, isError: false, isFetching: false, refetch: vi.fn() });
const pending = { data: undefined, isError: false, isFetching: true, refetch: vi.fn() };
const failed = (retry = vi.fn()) => ({ data: undefined, isError: true, isFetching: false, refetch: retry });

const STATUSES = ["new", "in_progress", "waiting_requester", "resolved", "closed", "rejected", "cancelled"] as const;
const statusCounts = (counts: number[]) => ok({
    total: counts.reduce((sum, count) => sum + count, 0), generated_at,
    items: STATUSES.map((status, index) => ({ status, count: counts[index]! })),
});

function arrange(
    dashboard: Partial<Record<"late" | "workload" | "firstResponse", unknown>> = {},
    summary: Partial<Record<"status" | "priority" | "category" | "resolution", unknown>> = {},
) {
    const reloadSummary = vi.fn().mockResolvedValue(undefined);
    const reloadDashboard = vi.fn().mockResolvedValue(undefined);
    mocks.summary = {
        status: statusCounts([7, 11, 3, 6, 7, 2, 1]),
        priority: ok({ total: 9, generated_at, items: [{ priority: "high", count: 3 }, { priority: "low", count: 2 }, { priority: null, count: 4 }] }),
        category: ok({
            total: 5, generated_at,
            items: [
                { category: { id: "c1", name: "Jaringan", is_active: true }, count: 4 },
                { category: { id: "c2", name: "Printer lama", is_active: false }, count: 1 },
                { category: { id: "c3", name: "<b>x</b>", is_active: true }, count: 0 },
            ],
        }),
        resolution: ok({
            generated_at, period_start: generated_at, overall: { average_minutes: 260, ticket_count: 3 },
            by_priority: [
                { priority: "high", average_minutes: 240, ticket_count: 1 },
                { priority: "medium", average_minutes: 270, ticket_count: 2 },
                { priority: "low", average_minutes: null, ticket_count: 0 },
            ],
        }),
        reload: reloadSummary,
        ...summary,
    };
    mocks.dashboard = {
        late: ok({
            count: 7, generated_at,
            items: [{ number: 101, title: "<b>x</b>", target_at: new Date("2027-01-15T03:00:00Z"), late_minutes: 4320, assignee: { id: "p1", name: "Staf S1" } }],
        }),
        workload: ok({
            generated_at,
            items: [
                { person: { id: "d-1", name: "Dimas" }, is_it_staff: true, open_count: 6, late_count: 4 },
                { person: { id: "p2", name: "Staf S2" }, is_it_staff: true, open_count: 5, late_count: 0 },
                { person: { id: "b-1", name: "Budi" }, is_it_staff: true, open_count: 6, late_count: 0 },
                { person: { id: "p4", name: "Kosong" }, is_it_staff: true, open_count: 0, late_count: 0 },
                { person: { id: "p5", name: "Lama" }, is_it_staff: false, open_count: 0, late_count: 0 },
            ],
        }),
        firstResponse: ok({ average_minutes: 195, ticket_count: 2, period_start: generated_at, generated_at }),
        reload: reloadDashboard,
        ...dashboard,
    };
    return { reloadSummary, reloadDashboard };
}

const region = (name: string) => screen.getByRole("region", { name });

describe("Dasbor IT page: layout", () => {
    it("shows the header, the four KPI tiles, the late list and workload, then the four charts in order (AC28)", () => {
        arrange();
        render(<DashboardPage />);
        expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Dasbor IT");
        expect(screen.getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent)).toEqual([
            "LEWAT TARGET", "TIKET TERBUKA", "RATA-RATA RESPONS PERTAMA", "RATA-RATA WAKTU SELESAI",
            "Lewat Target", "Beban Kerja Staf",
            "Jumlah per Status", "Jumlah per Prioritas", "Jumlah per Kategori", "Waktu Selesai per Prioritas",
        ]);
    });

    it("gives the late list two thirds of the wide row", () => {
        arrange();
        render(<DashboardPage />);
        expect(region("Lewat Target").className).toContain("lg:col-span-2");
        expect(region("Beban Kerja Staf").className).not.toContain("lg:col-span-2");
    });
});

describe("Dasbor IT page: KPI tiles", () => {
    it("shows the late count in the destructive color above 0 and in the foreground color at 0 (AC34)", () => {
        arrange();
        const { unmount } = render(<DashboardPage />);
        const high = within(region("LEWAT TARGET")).getByText("7");
        expect(high.className).toContain("text-destructive");
        unmount();
        arrange({ late: ok({ count: 0, items: [], generated_at }) });
        render(<DashboardPage />);
        const zero = within(region("LEWAT TARGET")).getByText("0");
        expect(zero.className).toContain("text-foreground");
        expect(zero.className).not.toContain("text-destructive");
    });

    it("shows the sum of the open counts and the IT Staff count (AC36)", () => {
        arrange();
        render(<DashboardPage />);
        const tile = region("TIKET TERBUKA");
        expect(within(tile).getByText("17")).toBeTruthy();
        expect(within(tile).getByText("4 Staf IT")).toBeTruthy();
    });

    it("shows the two averages and 'Belum ada data' (AC13, AC16)", () => {
        arrange();
        const { unmount } = render(<DashboardPage />);
        expect(within(region("Rata-rata Respons Pertama")).getByText("3 jam 15 menit")).toBeTruthy();
        expect(within(region("RATA-RATA WAKTU SELESAI")).getByText("4 jam 20 menit")).toBeTruthy();
        unmount();
        arrange({ firstResponse: ok({ average_minutes: null, ticket_count: 0, period_start: generated_at, generated_at }) });
        render(<DashboardPage />);
        expect(within(region("Rata-rata Respons Pertama")).getByText("Belum ada data")).toBeTruthy();
    });
});

describe("Dasbor IT page: late list", () => {
    it("shows a late row that links to the ticket, with the title as text (AC5, AC9, AB8)", () => {
        arrange();
        render(<DashboardPage />);
        const link = screen.getByRole("link", { name: /TKT-101/ });
        expect(link.getAttribute("href")).toBe("/ticket/101");
        expect(link.textContent).toContain("<b>x</b>");
        expect(link.textContent).toContain("Staf S1");
        expect(link.textContent).toContain("15 Jan 2027, 10.00");
        expect(link.textContent).toContain("Lewat 3 hari");
        expect(link.querySelector("b")).toBeNull();
    });

    it("shows the empty late text (AC8)", () => {
        arrange({ late: ok({ count: 0, items: [], generated_at }) });
        render(<DashboardPage />);
        expect(screen.getByText("Tidak ada tiket lewat target.")).toBeTruthy();
        expect(screen.getByText("Semua tiket Baru dan Diproses masih dalam target.")).toBeTruthy();
    });
});

describe("Dasbor IT page: workload chart", () => {
    it("shows both parts as text and keeps the answer order (AC33)", () => {
        arrange();
        render(<DashboardPage />);
        const card = region("Beban Kerja Staf");
        const names = within(card).getAllByRole("link").map((link) => link.textContent);
        expect(names).toEqual(["Dimas", "Staf S2", "Budi", "Kosong", "Lama"]);
        expect(within(card).getByText("6 terbuka · 4 lewat target")).toBeTruthy();
        expect(within(card).getByText("5 terbuka · 0 lewat target")).toBeTruthy();
    });

    it("links each name to the queue of that person and marks a former IT Staff (AC10, AC12, AC35)", () => {
        arrange();
        render(<DashboardPage />);
        const href = within(region("Beban Kerja Staf")).getByRole("link", { name: "Dimas" }).getAttribute("href") ?? "";
        expect(href).toContain("view=assigned");
        expect(href).toContain("assignee_id=d-1");
        expect(within(region("Beban Kerja Staf")).getByText("Bukan Staf IT lagi")).toBeTruthy();
    });

    it("shows the empty text without a row (AC10)", () => {
        arrange({ workload: ok({ items: [], generated_at }) });
        render(<DashboardPage />);
        expect(screen.getByText("Belum ada Staf IT.")).toBeTruthy();
        expect(within(region("TIKET TERBUKA")).getByText("0 Staf IT")).toBeTruthy();
    });
});

describe("Dasbor IT page: count charts", () => {
    it("shows each status row with its number and the total (AC30)", () => {
        arrange();
        render(<DashboardPage />);
        const card = region("Jumlah per Status");
        expect(within(card).getByText("Total 37")).toBeTruthy();
        const rows = within(within(card).getByRole("list", { name: "Jumlah per Status" })).getAllByRole("listitem");
        expect(rows.map((row) => row.textContent)).toEqual([
            "Baru: 7", "Diproses: 11", "Menunggu Pemohon: 3", "Selesai: 6", "Ditutup: 7", "Ditolak: 2", "Dibatalkan: 1",
        ]);
    });

    it("shows 7 rows of 0 and Total 0 without NaN (AC31, AC15)", () => {
        arrange({}, { status: statusCounts([0, 0, 0, 0, 0, 0, 0]) });
        const { container } = render(<DashboardPage />);
        const card = region("Jumlah per Status");
        expect(within(card).getByText("Total 0")).toBeTruthy();
        const rows = within(within(card).getByRole("list", { name: "Jumlah per Status" })).getAllByRole("listitem");
        expect(rows).toHaveLength(7);
        expect(rows.every((row) => row.textContent?.endsWith(": 0"))).toBe(true);
        expect(container.innerHTML).not.toContain("NaN");
    });

    it("names priority null 'Belum Ditetapkan' (AC16)", () => {
        arrange();
        render(<DashboardPage />);
        expect(within(region("Jumlah per Prioritas")).getByText("Belum Ditetapkan: 4")).toBeTruthy();
    });

    it("marks an inactive category and renders a name as text (AC17, AB8)", () => {
        arrange();
        render(<DashboardPage />);
        const card = region("Jumlah per Kategori");
        expect(within(card).getByText("Printer lama Nonaktif: 1")).toBeTruthy();
        expect(within(card).getByText("Nonaktif").className).toContain("bg-secondary");
        expect(within(card).getByText("<b>x</b>: 0")).toBeTruthy();
        expect(card.querySelector("b")).toBeNull();
    });

    it("shows 'Belum ada kategori.' for an empty category answer", () => {
        arrange({}, { category: ok({ items: [], total: 0, generated_at }) });
        render(<DashboardPage />);
        expect(screen.getByText("Belum ada kategori.")).toBeTruthy();
    });

    it("shows the duration and 'Belum ada data' per priority (AC24, AC32)", () => {
        arrange();
        render(<DashboardPage />);
        const rows = within(region("Waktu Selesai per Prioritas")).getAllByRole("listitem").map((row) => row.textContent);
        expect(rows).toEqual(["Tinggi: 4 jam (1 tiket)", "Sedang: 4 jam 30 menit (2 tiket)", "Rendah: Belum ada data"]);
    });
});

describe("Dasbor IT page: states", () => {
    it("shows a skeleton in a card that loads", () => {
        arrange({}, { priority: pending });
        render(<DashboardPage />);
        expect(within(region("Jumlah per Prioritas")).getByTestId("card-skeleton")).toBeTruthy();
    });

    it("a failing chart shows its Alert and 'Coba Lagi' while the other cards keep data (AC22)", () => {
        const retry = vi.fn();
        arrange({}, { priority: failed(retry) });
        render(<DashboardPage />);
        const card = region("Jumlah per Prioritas");
        expect(within(card).getByText("Data tidak dapat dimuat.")).toBeTruthy();
        fireEvent.click(within(card).getByRole("button", { name: "Coba Lagi" }));
        expect(retry).toHaveBeenCalledOnce();
        expect(within(region("Jumlah per Status")).getByText("Total 37")).toBeTruthy();
        expect(screen.getAllByRole("alert")).toHaveLength(1);
    });

    it("a failing workload shows an Alert in the tile and in the chart while the late list keeps data", () => {
        arrange({ workload: failed() });
        render(<DashboardPage />);
        expect(screen.getAllByRole("alert")).toHaveLength(2);
        expect(screen.getByRole("link", { name: /TKT-101/ })).toBeTruthy();
    });

    it("'Muat Ulang' reloads the S7 and S12 cards (AC19)", async () => {
        const { reloadSummary, reloadDashboard } = arrange();
        render(<DashboardPage />);
        fireEvent.click(screen.getByRole("button", { name: "Muat Ulang" }));
        await waitFor(() => expect(reloadSummary).toHaveBeenCalledOnce());
        expect(reloadDashboard).toHaveBeenCalledOnce();
    });
});
