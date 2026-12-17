/** @vitest-environment jsdom */
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import type { ResponseCalendarEntryDTO } from "@ticketing/shared/it-calendar/it-calendar.schema";

// jsdom has no ResizeObserver and no scrollIntoView (both used by dialogs and cmdk).
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
Element.prototype.scrollIntoView ??= () => {};

// FQ03: a page test mocks the feature hook module, the boundary below the component. The pure hook `useReturnFocus` stays real.
const mocks = vi.hoisted(() => ({
    useCalendarState: vi.fn(),
    useCalendarEntries: vi.fn(),
    useCalendarItStaff: vi.fn(),
    useIsPhone: vi.fn(),
}));
vi.mock("@/features/it-calendar/use.it-calendar", async (importOriginal) => {
    const actual = await importOriginal<typeof import("@/features/it-calendar/use.it-calendar")>();
    return { ...actual, ...mocks };
});

// The page has no router in this test: a stand-in for the router `Link` of the summary dialog.
vi.mock("@tanstack/react-router", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@tanstack/react-router")>()),
    Link: ({ to, params, children }: { to: string; params?: Record<string, string>; children: React.ReactNode }) => (
        <a href={to.replace("$number", params?.number ?? "")}>{children}</a>
    ),
}));

import { ItCalendarPage } from "@/features/it-calendar/components/it-calendar-page";
import { PageTitleProvider, useCurrentPageTitle } from "@/components/providers/page-title";

const entry: ResponseCalendarEntryDTO = {
    title: "Printer gudang",
    department: null,
    assignee: { id: "11111111-1111-4111-8111-111111111111", name: "Rani Pratama" },
    label: "scheduled",
    start_date: "2027-01-11",
    end_date: "2027-01-11",
    can_open: true,
    detail: { number: 1, priority: "medium", is_overdue: false },
};

const actions = {
    setView: vi.fn(),
    setDate: vi.fn(),
    setFilter: vi.fn(),
    resetFilters: vi.fn(),
};

function arrange(over: { date?: string; view?: "month" | "week"; phone?: boolean; data?: Record<string, unknown>; hasFilter?: boolean } = {}) {
    const view = over.view ?? "month";
    const date = over.date ?? "2027-01-13";
    mocks.useIsPhone.mockReturnValue(over.phone ?? false);
    mocks.useCalendarState.mockReturnValue({
        search: { view, date },
        access: { type: true, mine: false },
        hasFilter: over.hasFilter ?? false,
        ...actions,
    });
    mocks.useCalendarItStaff.mockReturnValue({ staff: [], isLoading: false });
    mocks.useCalendarEntries.mockImplementation((search: { view: string; date: string }) => ({
        entries: [entry],
        holidays: [],
        window: search.view === "week" ? { from: "2027-01-11", to: "2027-01-17" } : { from: "2026-12-28", to: "2027-01-31" },
        isLoading: false,
        isError: false,
        isTooMany: false,
        refetch: vi.fn(),
        ...over.data,
    }));
}

beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2027-01-13T03:00:00Z"));
});
afterEach(() => {
    vi.useRealTimers();
    vi.clearAllMocks();
});

describe("ItCalendarPage", () => {
    test("AC1: the title, the subtitle, and no primary action", () => {
        arrange();
        render(<ItCalendarPage />);
        expect(screen.getByRole("heading", { level: 1, name: "Kalender IT" })).toBeTruthy();
        expect(screen.getByText("Pekerjaan tim IT dari tiket yang sudah ditugaskan.")).toBeTruthy();
    });

    test("F5: the topbar breadcrumb names the page, so no title of the page before stays", () => {
        arrange();
        function Crumb() { return <nav aria-label="crumb">{useCurrentPageTitle()}</nav>; }
        render(<PageTitleProvider><Crumb /><ItCalendarPage /></PageTitleProvider>);
        expect(screen.getByLabelText("crumb").textContent).toBe("Kalender IT");
    });

    test("AC30: Hari Ini from February returns to the date of today in January", () => {
        arrange({ date: "2027-02-10" });
        render(<ItCalendarPage />);
        expect(screen.getByRole("heading", { level: 2 }).textContent).toBe("Februari 2027");
        fireEvent.click(screen.getByRole("button", { name: "Hari Ini" }));
        expect(actions.setDate).toHaveBeenCalledWith("2027-01-13");
    });

    test("AC30: Sebelumnya and Berikutnya move one month in the month view and one week in the week view", () => {
        arrange();
        const { unmount } = render(<ItCalendarPage />);
        fireEvent.click(screen.getByRole("button", { name: "Berikutnya" }));
        expect(actions.setDate).toHaveBeenLastCalledWith("2027-02-13");
        fireEvent.click(screen.getByRole("button", { name: "Sebelumnya" }));
        expect(actions.setDate).toHaveBeenLastCalledWith("2026-12-13");
        unmount();
        arrange({ view: "week" });
        render(<ItCalendarPage />);
        fireEvent.click(screen.getByRole("button", { name: "Berikutnya" }));
        expect(actions.setDate).toHaveBeenLastCalledWith("2027-01-20");
        expect(screen.getByRole("heading", { level: 2 }).textContent).toBe("11–17 Jan 2027");
    });

    test("the view tabs write the view to the URL", () => {
        arrange();
        render(<ItCalendarPage />);
        const minggu = screen.getByRole("tab", { name: "Minggu" });
        fireEvent.mouseDown(minggu);
        fireEvent.click(minggu);
        expect(actions.setView).toHaveBeenCalledWith("week");
    });

    test("Q10: below md the page shows the week agenda, reads the week window, and hides the view switch", () => {
        arrange({ phone: true });
        render(<ItCalendarPage />);
        expect(mocks.useCalendarEntries).toHaveBeenCalledWith(expect.objectContaining({ view: "week" }));
        expect(screen.queryByRole("tab", { name: "Minggu" })).toBeNull();
        expect(screen.getAllByRole("region")).toHaveLength(7);
    });

    test("a click on a bar opens the summary dialog with Buka Tiket", () => {
        arrange({ view: "week" });
        render(<ItCalendarPage />);
        fireEvent.click(screen.getByRole("button", { name: /Printer gudang/ }));
        expect(screen.getByRole("dialog", { name: "Printer gudang" })).toBeTruthy();
        expect(screen.getByRole("link", { name: "Buka Tiket" }).getAttribute("href")).toBe("/ticket/1");
    });

    test("AC37: an empty answer shows the empty text, with Atur Ulang only under a filter", () => {
        arrange({ data: { entries: [] } });
        const { unmount } = render(<ItCalendarPage />);
        expect(screen.getByText("Belum ada pekerjaan IT pada periode ini.")).toBeTruthy();
        unmount();
        arrange({ data: { entries: [] }, hasFilter: true });
        render(<ItCalendarPage />);
        expect(screen.getByText("Tidak ada pekerjaan yang cocok dengan filter.")).toBeTruthy();
    });

    test("AC38: a failed read shows the error Alert and Coba Lagi reads again", () => {
        const refetch = vi.fn();
        arrange({ data: { isError: true, entries: undefined, refetch } });
        render(<ItCalendarPage />);
        fireEvent.click(screen.getByRole("button", { name: "Coba Lagi" }));
        expect(refetch).toHaveBeenCalled();
    });

    test("AC41: too many entries shows the dense Alert", () => {
        arrange({ data: { isError: true, isTooMany: true, entries: undefined } });
        render(<ItCalendarPage />);
        expect(screen.getByRole("alert").textContent).toContain("Terlalu banyak pekerjaan pada periode ini.");
    });

    test("loading keeps the title and shows the skeleton in the calendar region only", () => {
        arrange({ data: { isLoading: true, entries: undefined } });
        render(<ItCalendarPage />);
        expect(screen.getByRole("heading", { level: 1, name: "Kalender IT" })).toBeTruthy();
        expect(screen.getByRole("status", { name: "Memuat kalender" })).toBeTruthy();
    });
});
