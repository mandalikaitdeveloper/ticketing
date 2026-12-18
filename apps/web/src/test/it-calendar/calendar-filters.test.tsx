/** @vitest-environment jsdom */
import { afterEach, describe, expect, test, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import type { ResponseCalendarEntryDTO } from "@ticketing/shared/it-calendar/it-calendar.schema";
import { CalendarFilters } from "@/features/it-calendar/components/calendar-filters";
import { CalendarWeekAgenda } from "@/features/it-calendar/components/calendar-week-agenda";

// jsdom has no ResizeObserver and no scrollIntoView (both used by cmdk in the select filter).
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
Element.prototype.scrollIntoView ??= () => {};

const STAFF = [
    { id: "11111111-1111-4111-8111-111111111111", name: "Dani Saputra" },
    { id: "22222222-2222-4222-8222-222222222222", name: "Rani Pratama" },
];

function setup(over: Partial<React.ComponentProps<typeof CalendarFilters>> = {}) {
    const onChange = vi.fn();
    const onReset = vi.fn();
    render(
        <CalendarFilters
            search={{ view: "month", date: "2027-01-13" }}
            access={{ type: true, mine: false }}
            hasFilter={false}
            staff={STAFF}
            onChange={onChange}
            onReset={onReset}
            {...over}
        />,
    );
    return { onChange, onReset };
}

afterEach(() => vi.clearAllMocks());

describe("CalendarFilters", () => {
    test("AC25: Jenis Permintaan shows for a reader of assigned or all tickets", () => {
        setup({ access: { type: true, mine: false } });
        expect(screen.getByRole("combobox", { name: "Jenis Permintaan" })).toBeTruthy();
    });

    test("AC26: Jenis Permintaan is hidden for a Requester", () => {
        setup({ access: { type: false, mine: true } });
        expect(screen.queryByRole("combobox", { name: "Jenis Permintaan" })).toBeNull();
    });

    test("AC27: Tiket Saya shows with read-own and hides without it", () => {
        const { onChange } = setup({ access: { type: false, mine: true } });
        const toggle = screen.getByRole("switch", { name: "Tiket Saya" });
        fireEvent.click(toggle);
        expect(onChange).toHaveBeenCalledWith({ mine: true });
    });

    test("AC27: Tiket Saya is hidden for the IT Staff", () => {
        setup({ access: { type: true, mine: false } });
        expect(screen.queryByRole("switch", { name: "Tiket Saya" })).toBeNull();
    });

    test("AC28: the Staf IT options come from the it-staff query and a pick writes staff_id", async () => {
        const { onChange } = setup();
        fireEvent.click(screen.getByRole("combobox", { name: "Staf IT" }));
        const options = await screen.findAllByRole("option");
        expect(options.map((option) => option.textContent)).toEqual(["Dani Saputra", "Rani Pratama"]);
        fireEvent.click(within(document.body).getByRole("option", { name: "Rani Pratama" }));
        expect(onChange).toHaveBeenCalledWith({ staff_id: STAFF[1]!.id });
    });

    test("AC29: Keterangan has the four labels and a pick writes label", async () => {
        const { onChange } = setup();
        fireEvent.click(screen.getByRole("combobox", { name: "Keterangan" }));
        const options = await screen.findAllByRole("option");
        expect(options.map((option) => option.textContent)).toEqual(["Dijadwalkan", "Dikerjakan", "Menunggu Pemohon", "Selesai"]);
        fireEvent.click(screen.getByRole("option", { name: "Selesai" }));
        expect(onChange).toHaveBeenCalledWith({ label: "done" });
    });

    test("a Jenis Permintaan pick writes type", async () => {
        const { onChange } = setup();
        fireEvent.click(screen.getByRole("combobox", { name: "Jenis Permintaan" }));
        fireEvent.click(await screen.findByRole("option", { name: "Error Sistem" }));
        expect(onChange).toHaveBeenCalledWith({ type: "incident" });
    });

    test("the placeholders say that no filter is set", () => {
        setup();
        expect(screen.getByRole("combobox", { name: "Staf IT" }).textContent).toContain("Semua staf");
        expect(screen.getByRole("combobox", { name: "Keterangan" }).textContent).toContain("Semua keterangan");
        expect(screen.getByRole("combobox", { name: "Jenis Permintaan" }).textContent).toContain("Semua jenis");
    });

    test("AC36: Atur Ulang shows only while a filter is active and resets", () => {
        const { onReset } = setup({ hasFilter: true, search: { view: "month", date: "2027-01-13", label: "done" } });
        fireEvent.click(screen.getByRole("button", { name: "Atur Ulang" }));
        expect(onReset).toHaveBeenCalled();
    });

    test("AC36: Atur Ulang is absent without a filter", () => {
        setup({ hasFilter: false });
        expect(screen.queryByRole("button", { name: "Atur Ulang" })).toBeNull();
    });
});

const entry = (title: string, start: string, end: string): ResponseCalendarEntryDTO => ({
    title,
    department: null,
    assignee: { id: "x", name: "Rani Pratama" },
    helpers: [],
    label: "scheduled",
    start_date: start,
    end_date: end,
    can_open: false,
    detail: null,
});

describe("CalendarWeekAgenda", () => {
    const WEEK = { from: "2027-01-11", to: "2027-01-17" };

    test("AC31: seven day sections, Monday to Sunday, with Tidak ada pekerjaan on an empty day", () => {
        render(<CalendarWeekAgenda entries={[entry("Printer gudang", "2027-01-11", "2027-01-11")]} holidays={[]} window={WEEK} today="2027-01-13" onOpenEntry={vi.fn()} onOpenDay={vi.fn()} />);
        const sections = screen.getAllByRole("region");
        expect(sections).toHaveLength(7);
        expect(within(sections[0]!).getByText("Senin, 11 Januari 2027")).toBeTruthy();
        expect(within(sections[0]!).getByRole("button", { name: /Printer gudang · Rani Pratama/ })).toBeTruthy();
        expect(within(sections[1]!).getByText("Tidak ada pekerjaan.")).toBeTruthy();
        expect(within(sections[6]!).getByText("Minggu, 17 Januari 2027")).toBeTruthy();
    });

    test("a multi-day bar shows on each day it covers, and a holiday shows its name", () => {
        render(<CalendarWeekAgenda entries={[entry("VPN putus", "2027-01-12", "2027-01-13")]} holidays={[{ date: "2027-01-14", name: "Libur Contoh" }]} window={WEEK} today="2027-01-13" onOpenEntry={vi.fn()} onOpenDay={vi.fn()} />);
        expect(screen.getAllByRole("button", { name: /VPN putus/ })).toHaveLength(2);
        expect(screen.getByText("Libur Contoh")).toBeTruthy();
    });

    test("a click on a bar opens the summary", () => {
        const onOpenEntry = vi.fn();
        const target = entry("Printer gudang", "2027-01-11", "2027-01-11");
        render(<CalendarWeekAgenda entries={[target]} holidays={[]} window={WEEK} today="2027-01-13" onOpenEntry={onOpenEntry} onOpenDay={vi.fn()} />);
        fireEvent.click(screen.getByRole("button", { name: /Printer gudang/ }));
        expect(onOpenEntry).toHaveBeenCalledWith(target);
    });
});
