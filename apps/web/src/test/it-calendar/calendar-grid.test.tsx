/** @vitest-environment jsdom */
import { afterEach, describe, expect, test, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import type { ResponseCalendarEntryDTO } from "@ticketing/shared/it-calendar/it-calendar.schema";
import { CalendarMonthGrid } from "@/features/it-calendar/components/calendar-month-grid";
import { CalendarWeekGrid } from "@/features/it-calendar/components/calendar-week-grid";

const entry = (title: string, start: string, end: string, over: Partial<ResponseCalendarEntryDTO> = {}): ResponseCalendarEntryDTO => ({
    title,
    department: null,
    assignee: { id: "11111111-1111-4111-8111-111111111111", name: "Rani Pratama" },
    helpers: [],
    label: "scheduled",
    start_date: start,
    end_date: end,
    can_open: false,
    detail: null,
    ...over,
});

const MONTH = { from: "2026-12-28", to: "2027-01-31" };
const WEEK = { from: "2027-01-11", to: "2027-01-17" };

function setup(entries: ResponseCalendarEntryDTO[], holidays: { date: string; name: string }[] = []) {
    const onOpenEntry = vi.fn();
    const onOpenDay = vi.fn();
    const utils = render(
        <CalendarMonthGrid entries={entries} holidays={holidays} window={MONTH} date="2027-01-13" today="2027-01-13" onOpenEntry={onOpenEntry} onOpenDay={onOpenDay} />,
    );
    return { ...utils, onOpenEntry, onOpenDay };
}

afterEach(() => vi.clearAllMocks());

describe("CalendarMonthGrid", () => {
    test("AC30: the week starts on Monday and the first cell is the Monday of the window", () => {
        const { container } = setup([]);
        const header = Array.from(container.querySelectorAll("[data-view=month] > div:first-child > div")).map((cell) => cell.textContent);
        expect(header).toEqual(["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"]);
        const first = container.querySelector("time");
        expect(first?.getAttribute("datetime")).toBe("2026-12-28");
        expect(container.querySelectorAll("time")).toHaveLength(35);
    });

    test("AC33: a bar reads the title and the IT Staff name", () => {
        setup([entry("Printer gudang", "2027-01-11", "2027-01-13")]);
        expect(screen.getByRole("button", { name: /Printer gudang · Rani Pratama/ })).toBeTruthy();
    });

    test("AC34: five bars on Mon 11 Jan show three and '+2 lainnya', which opens the day", () => {
        const entries = ["A", "B", "C", "D", "E"].map((title) => entry(`Tiket ${title}`, "2027-01-11", "2027-01-11"));
        const { onOpenDay } = setup(entries);
        expect(screen.getAllByRole("button", { name: /^Tiket / })).toHaveLength(3);
        fireEvent.click(screen.getByRole("button", { name: "+2 lainnya" }));
        expect(onOpenDay).toHaveBeenCalledWith("2027-01-11");
    });

    test("a bar across a week edge continues on the next row with one Tab stop", () => {
        setup([entry("VPN putus", "2027-01-14", "2027-01-20")]);
        const bars = screen.getAllByText("VPN putus").map((node) => node.closest("button"));
        expect(bars).toHaveLength(2);
        expect(bars[0]?.getAttribute("tabindex")).toBeNull();
        expect(bars[1]?.getAttribute("tabindex")).toBe("-1");
        expect(screen.getAllByRole("button", { name: /VPN putus/ })).toHaveLength(1);
    });

    // jsdom has no Tab key and no Enter-to-click. A native button in the Tab order (no tabindex, not disabled) takes Enter and Space.
    test("AC35: a bar is a native button in the Tab order and opens on click", () => {
        const target = entry("Printer gudang", "2027-01-11", "2027-01-11");
        const { onOpenEntry } = setup([target]);
        const bar = screen.getByRole("button", { name: /Printer gudang/ });
        expect(bar.tagName).toBe("BUTTON");
        expect(bar.getAttribute("tabindex")).toBeNull();
        expect((bar as HTMLButtonElement).disabled).toBe(false);
        bar.focus();
        expect(document.activeElement).toBe(bar);
        fireEvent.click(bar);
        expect(onOpenEntry).toHaveBeenCalledWith(target);
    });

    test("AC43: a title with markup renders as text", () => {
        const { container } = setup([entry('<img src=x onerror="alert(1)">', "2027-01-11", "2027-01-11")]);
        expect(container.querySelector("img")).toBeNull();
        expect(screen.getByText('<img src=x onerror="alert(1)">')).toBeTruthy();
    });

    test("AC103: a bar shows the PIC with +N for N helpers, and the name alone without helpers", () => {
        const helpers = [{ id: "a", name: "Andi" }, { id: "c", name: "Citra" }];
        setup([entry("Printer gudang", "2027-01-11", "2027-01-11", { helpers }), entry("Scanner kantor", "2027-01-12", "2027-01-12")]);
        expect(screen.getByRole("button", { name: /^Printer gudang · Rani Pratama \+2/ })).toBeTruthy();
        expect(screen.getByRole("button", { name: /^Scanner kantor · Rani Pratama(?! \+)/ })).toBeTruthy();
    });

    test("AC103: the PIC and +N are separate visible text, so a narrow bar cuts the title first", () => {
        const helpers = [{ id: "a", name: "Andi" }, { id: "c", name: "Citra" }];
        setup([entry("Printer gudang", "2027-01-11", "2027-01-11", { helpers })]);
        const bar = screen.getByRole("button", { name: /^Printer gudang/ });
        expect(within(bar).getByText("Printer gudang").className).toContain("truncate");
        expect(within(bar).getByText("· Rani Pratama")).toBeTruthy();
        expect(within(bar).getByText("+2").className).toContain("shrink-0");
    });

    test("AC45: each label has its text and its token class", () => {
        const labels = [
            ["scheduled", "Dijadwalkan", "text-info"],
            ["in_progress", "Dikerjakan", "text-warning"],
            ["waiting_requester", "Menunggu Pemohon", "text-warning"],
            ["done", "Selesai", "text-success"],
        ] as const;
        setup(labels.map(([label], index) => entry(`Tiket ${label}`, `2027-01-1${index}`, `2027-01-1${index}`, { label, assignee: { id: "x", name: `Staf ${index}` } })));
        for (const [label, text, tokenClass] of labels) {
            const bar = screen.getByRole("button", { name: new RegExp(`Tiket ${label}`) });
            expect(bar.className).toContain(tokenClass);
            // DS-A05: the status is visible text in the bar, not only color or sr-only text.
            const visible = within(bar).getByText(text);
            expect(visible.className).not.toContain("sr-only");
            expect(visible.className).toContain("truncate");
        }
    });

    test("AC32: a holiday cell is grey and shows its name", () => {
        const { container } = setup([], [{ date: "2027-01-01", name: "Tahun Baru" }]);
        expect(screen.getByText("Tahun Baru")).toBeTruthy();
        const grey = container.querySelectorAll("[data-holiday=true]");
        expect(grey).toHaveLength(1);
        expect(grey[0]?.className).toContain("bg-muted");
    });

    test("days outside the shown month look muted", () => {
        const { container } = setup([]);
        expect(container.querySelector('time[datetime="2026-12-28"]')?.className).toContain("text-muted-foreground");
        expect(container.querySelector('time[datetime="2027-01-13"]')?.className).toContain("bg-primary");
    });
});

describe("CalendarWeekGrid", () => {
    test("shows every bar of the week with no cap", () => {
        const entries = ["A", "B", "C", "D", "E"].map((title) => entry(`Tiket ${title}`, "2027-01-11", "2027-01-11"));
        render(<CalendarWeekGrid entries={entries} holidays={[]} window={WEEK} today="2027-01-13" onOpenEntry={vi.fn()} onOpenDay={vi.fn()} />);
        expect(screen.getAllByRole("button", { name: /^Tiket / })).toHaveLength(5);
        expect(screen.queryByText(/lainnya/)).toBeNull();
    });
});
