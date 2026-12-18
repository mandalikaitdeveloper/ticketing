/** @vitest-environment jsdom */
import { afterEach, describe, expect, test, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import type { ResponseCalendarEntryDTO } from "@ticketing/shared/it-calendar/it-calendar.schema";
import { CalendarDayDialog } from "@/features/it-calendar/components/calendar-day-dialog";
import { CalendarSummaryDialog } from "@/features/it-calendar/components/calendar-summary-dialog";
import { CalendarWeekAgenda } from "@/features/it-calendar/components/calendar-week-agenda";
import { CalendarEmpty, CalendarError, CalendarSkeleton, CalendarTooMany } from "@/features/it-calendar/components/calendar-states";

// The dialog has no router in this test. A stand-in for the router `Link` marks the anchor, so a plain `<a href>`
// (a full page load) fails the test.
vi.mock("@tanstack/react-router", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@tanstack/react-router")>()),
    Link: ({ to, params, children }: { to: string; params?: Record<string, string>; children: React.ReactNode }) => (
        <a data-router-link="true" href={to.replace("$number", params?.number ?? "")}>{children}</a>
    ),
}));

const STAFF = { id: "11111111-1111-4111-8111-111111111111", name: "Rani Pratama" };

const entry = (over: Partial<ResponseCalendarEntryDTO> = {}): ResponseCalendarEntryDTO => ({
    title: "Printer gudang",
    department: { slug: "gudang", display_name: "Gudang" },
    assignee: STAFF,
    helpers: [],
    label: "scheduled",
    start_date: "2027-01-11",
    end_date: "2027-01-15",
    can_open: false,
    detail: null,
    ...over,
});

afterEach(() => vi.clearAllMocks());

describe("CalendarSummaryDialog", () => {
    test("AC18: the five fields show, and no number, priority, or overdue row when detail is null", () => {
        render(<CalendarSummaryDialog entry={entry()} onClose={vi.fn()} />);
        const dialog = screen.getByRole("dialog", { name: "Printer gudang" });
        expect(within(dialog).getByText("Dijadwalkan")).toBeTruthy();
        expect(within(dialog).getByText("11–15 Jan 2027")).toBeTruthy();
        expect(within(dialog).getByText("Gudang")).toBeTruthy();
        expect(within(dialog).getByText("Rani Pratama")).toBeTruthy();
        expect(within(dialog).queryByText(/TKT-/)).toBeNull();
        expect(within(dialog).queryByText("Lewat Target")).toBeNull();
        expect(within(dialog).queryByText("Sedang")).toBeNull();
    });

    test("AC103: the summary lists the PIC and every helper, and shows no Pendamping row without helpers", () => {
        const { rerender } = render(<CalendarSummaryDialog entry={entry({ helpers: [{ id: "a", name: "Andi" }, { id: "c", name: "Citra" }] })} onClose={vi.fn()} />);
        const dialog = screen.getByRole("dialog", { name: "Printer gudang" });
        expect(within(dialog).getByText("Rani Pratama")).toBeTruthy();
        expect(within(dialog).getByText("Pendamping")).toBeTruthy();
        expect(within(dialog).getByText("Andi, Citra")).toBeTruthy();
        rerender(<CalendarSummaryDialog entry={entry({ helpers: [] })} onClose={vi.fn()} />);
        expect(screen.queryByText("Pendamping")).toBeNull();
    });

    test("AC19: the number, the priority, and Lewat Target show when detail is filled", () => {
        render(<CalendarSummaryDialog entry={entry({ detail: { number: 1, priority: "medium", is_overdue: true } })} onClose={vi.fn()} />);
        expect(screen.getByText("TKT-1")).toBeTruthy();
        expect(screen.getByText("Sedang")).toBeTruthy();
        expect(screen.getByText("Lewat Target")).toBeTruthy();
    });

    test("the Lewat Target badge is absent when the ticket is not overdue", () => {
        render(<CalendarSummaryDialog entry={entry({ detail: { number: 1, priority: "high", is_overdue: false } })} onClose={vi.fn()} />);
        expect(screen.getByText("Tinggi")).toBeTruthy();
        expect(screen.queryByText("Lewat Target")).toBeNull();
    });

    test("AC22: no department shows Tanpa departemen, and the slug stands in for a missing display name", () => {
        const { rerender } = render(<CalendarSummaryDialog entry={entry({ department: null })} onClose={vi.fn()} />);
        expect(screen.getByText("Tanpa departemen")).toBeTruthy();
        rerender(<CalendarSummaryDialog entry={entry({ department: { slug: "gudang", display_name: null } })} onClose={vi.fn()} />);
        expect(screen.getByText("gudang")).toBeTruthy();
    });

    test("one date shows when both ends are equal", () => {
        render(<CalendarSummaryDialog entry={entry({ start_date: "2027-01-11", end_date: "2027-01-11" })} onClose={vi.fn()} />);
        expect(screen.getByText("11 Jan 2027")).toBeTruthy();
    });

    test("AC23: Buka Tiket links to /ticket/<number> when can_open", () => {
        render(<CalendarSummaryDialog entry={entry({ can_open: true, detail: { number: 1, priority: "low", is_overdue: false } })} onClose={vi.fn()} />);
        const link = screen.getByRole("link", { name: "Buka Tiket" });
        expect(link.getAttribute("href")).toBe("/ticket/1");
        // Router navigation, not a full page load (docs/modules/navigation.md; a plain anchor reloads the app).
        expect(link.getAttribute("data-router-link")).toBe("true");
    });

    test("AC24: no Buka Tiket when can_open is false", () => {
        render(<CalendarSummaryDialog entry={entry({ can_open: false, detail: { number: 1, priority: "low", is_overdue: false } })} onClose={vi.fn()} />);
        expect(screen.queryByRole("link", { name: "Buka Tiket" })).toBeNull();
    });

    test("AC3: the dialog offers no action other than Buka Tiket and Tutup", () => {
        render(<CalendarSummaryDialog entry={entry({ can_open: true, detail: { number: 1, priority: "low", is_overdue: false } })} onClose={vi.fn()} />);
        const dialog = screen.getByRole("dialog");
        expect(within(dialog).getAllByRole("button").map((button) => button.textContent)).toEqual(["Tutup"]);
        expect(within(dialog).getAllByRole("link").map((link) => link.textContent)).toEqual(["Buka Tiket"]);
    });

    test("AC43: a title with markup renders as text", () => {
        render(<CalendarSummaryDialog entry={entry({ title: '<img src=x onerror="alert(1)">' })} onClose={vi.fn()} />);
        expect(screen.getByRole("dialog").querySelector("img")).toBeNull();
        expect(screen.getByRole("heading", { name: '<img src=x onerror="alert(1)">' })).toBeTruthy();
    });

    test("renders nothing when no entry is selected", () => {
        render(<CalendarSummaryDialog entry={null} onClose={vi.fn()} />);
        expect(screen.queryByRole("dialog")).toBeNull();
    });

    test("AC35: Tutup closes the dialog and focus returns to the bar", async () => {
        function Harness() {
            const [open, setOpen] = useState<ResponseCalendarEntryDTO | null>(null);
            const target = entry();
            return (
                <>
                    <button type="button" onClick={() => setOpen(target)}>
                        Bar Printer
                    </button>
                    <CalendarSummaryDialog entry={open} onClose={() => setOpen(null)} />
                </>
            );
        }
        render(<Harness />);
        const bar = screen.getByRole("button", { name: "Bar Printer" });
        bar.focus();
        fireEvent.click(bar);
        fireEvent.click(screen.getByRole("button", { name: "Tutup" }));
        await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
        await waitFor(() => expect(document.activeElement).toBe(bar));
    });
});

describe("CalendarSummaryDialog focus fallback", () => {
    test("when the opener is gone (a bar of the closed day dialog), focus goes to the fallback", async () => {
        function Harness() {
            const [barVisible, setBarVisible] = useState(true);
            const [open, setOpen] = useState<ResponseCalendarEntryDTO | null>(null);
            return (
                <>
                    <button type="button">+2 lainnya</button>
                    {barVisible ? (
                        <button
                            type="button"
                            onClick={() => {
                                setOpen(entry());
                                setBarVisible(false);
                            }}
                        >
                            Bar Hari
                        </button>
                    ) : null}
                    <CalendarSummaryDialog entry={open} onClose={() => setOpen(null)} returnFocusFallback={() => screen.getByRole("button", { name: "+2 lainnya" })} />
                </>
            );
        }
        render(<Harness />);
        const bar = screen.getByRole("button", { name: "Bar Hari" });
        bar.focus();
        fireEvent.click(bar);
        fireEvent.click(screen.getByRole("button", { name: "Tutup" }));
        await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: "+2 lainnya" })));
    });
});

describe("CalendarDayDialog", () => {
    const five = ["A", "B", "C", "D", "E"].map((letter) => entry({ title: `Tiket ${letter}`, start_date: "2027-01-11", end_date: "2027-01-11" }));

    test("AC103: the day dialog and the phone agenda show the PIC with +N for N helpers", () => {
        const withHelpers = entry({ title: "Tiket Bantu", start_date: "2027-01-11", end_date: "2027-01-11", helpers: [{ id: "a", name: "Andi" }, { id: "c", name: "Citra" }] });
        const { unmount } = render(<CalendarDayDialog date="2027-01-11" entries={[withHelpers]} holidays={[]} onOpenEntry={vi.fn()} onClose={vi.fn()} />);
        expect(within(screen.getByRole("dialog")).getByRole("button", { name: /^Tiket Bantu · Rani Pratama \+2/ })).toBeTruthy();
        unmount();
        render(<CalendarWeekAgenda entries={[withHelpers]} holidays={[]} window={{ from: "2027-01-11", to: "2027-01-17" }} today="2027-01-13" onOpenEntry={vi.fn()} onOpenDay={vi.fn()} />);
        expect(screen.getByRole("button", { name: /^Tiket Bantu · Rani Pratama \+2/ })).toBeTruthy();
    });

    test("AC34: lists all five bars of the day and a click opens the summary", () => {
        const onOpenEntry = vi.fn();
        render(<CalendarDayDialog date="2027-01-11" entries={[...five, entry({ title: "Hari lain", start_date: "2027-01-12", end_date: "2027-01-12" })]} holidays={[]} onOpenEntry={onOpenEntry} onClose={vi.fn()} />);
        const dialog = screen.getByRole("dialog", { name: "Senin, 11 Januari 2027" });
        const bars = within(dialog).getAllByRole("button", { name: /^Tiket / });
        expect(bars).toHaveLength(5);
        fireEvent.click(bars[2]!);
        expect(onOpenEntry).toHaveBeenCalledWith(expect.objectContaining({ title: "Tiket C" }));
    });

    test("AC32: a holiday shows its name in the dialog", () => {
        render(<CalendarDayDialog date="2027-01-01" entries={[]} holidays={[{ date: "2027-01-01", name: "Tahun Baru" }]} onOpenEntry={vi.fn()} onClose={vi.fn()} />);
        expect(screen.getByText("Hari libur: Tahun Baru")).toBeTruthy();
    });

    test("Tutup calls onClose", () => {
        const onClose = vi.fn();
        render(<CalendarDayDialog date="2027-01-11" entries={five} holidays={[]} onOpenEntry={vi.fn()} onClose={onClose} />);
        fireEvent.click(screen.getByRole("button", { name: "Tutup" }));
        expect(onClose).toHaveBeenCalled();
    });

    test("renders nothing when no day is selected", () => {
        render(<CalendarDayDialog date={null} entries={five} holidays={[]} onOpenEntry={vi.fn()} onClose={vi.fn()} />);
        expect(screen.queryByRole("dialog")).toBeNull();
    });
});

describe("calendar states", () => {
    test("AC37: the empty text without a filter has no reset action", () => {
        render(<CalendarEmpty hasFilter={false} onReset={vi.fn()} />);
        expect(screen.getByText("Belum ada pekerjaan IT")).toBeTruthy();
        expect(screen.getByText("Tiket yang dijadwalkan pada periode ini muncul di sini.")).toBeTruthy();
        expect(screen.queryByRole("button", { name: "Atur Ulang" })).toBeNull();
    });

    test("AC37: the empty text with a filter offers Atur Ulang", () => {
        const onReset = vi.fn();
        render(<CalendarEmpty hasFilter onReset={onReset} />);
        expect(screen.getByText("Pekerjaan tidak ditemukan")).toBeTruthy();
        expect(screen.getByText("Ubah atau atur ulang filter.")).toBeTruthy();
        fireEvent.click(screen.getByRole("button", { name: "Atur Ulang" }));
        expect(onReset).toHaveBeenCalled();
    });

    test("AC38: the error Alert reads again on Coba Lagi", () => {
        const onRetry = vi.fn();
        render(<CalendarError onRetry={onRetry} />);
        expect(screen.getByRole("alert").textContent).toContain("Kalender belum dapat dimuat. Periksa koneksi, lalu coba lagi.");
        fireEvent.click(screen.getByRole("button", { name: "Coba Lagi" }));
        expect(onRetry).toHaveBeenCalled();
    });

    test("AC41: the dense Alert names the Minggu view and the staff filter", () => {
        render(<CalendarTooMany />);
        expect(screen.getByRole("alert").textContent).toContain("Terlalu banyak pekerjaan pada periode ini. Pilih tampilan Minggu atau saring per staf.");
    });

    test("the skeleton is a busy region", () => {
        render(<CalendarSkeleton />);
        expect(screen.getByRole("status", { name: "Memuat kalender" }).getAttribute("aria-busy")).toBe("true");
    });
});
