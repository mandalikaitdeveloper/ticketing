/** @vitest-environment jsdom */
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { Provider, createStore } from "jotai";
import type { ResponseHolidayListDTO } from "@ticketing/shared/holiday/holiday.schema";
import { currentUserAtom } from "@/features/auth/auth.store";
import { ApiClientError } from "@/lib/api";
import { makeSession } from "@/test/auth/session.fixture";

// FQ03: a page test mocks the feature hook module, the boundary below the component.
const mocks = vi.hoisted(() => ({
    useHolidays: vi.fn(),
    setYear: vi.fn(),
    create: vi.fn(),
    rename: vi.fn(),
    remove: vi.fn(),
}));
vi.mock("@/features/holiday/use.holiday", () => ({
    useHolidays: mocks.useHolidays,
    useHolidayTableState: () => ({ queryParams: { year: 2026 }, setYear: mocks.setYear }),
    useFormHoliday: () => ({
        create: { mutateAsync: mocks.create, isPending: false },
        rename: { mutateAsync: mocks.rename, isPending: false },
    }),
    useActionHoliday: () => ({ remove: { mutateAsync: mocks.remove, isPending: false } }),
}));

// jsdom has no ResizeObserver (dialog primitives) and no scrollIntoView (cmdk).
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
Element.prototype.scrollIntoView ??= () => {};

import { HolidayPage } from "@/features/holiday/components";

const READ = "ticketing:holiday:read";
const MANAGE = "ticketing:holiday:manage";
const YEARS = [2025, 2026, 2027, 2028];

const listOf = (overrides: Partial<ResponseHolidayListDTO> = {}) => ({
    data: {
        year: 2026, years: YEARS, missing_years: [],
        items: [{ date: "2026-12-25", name: "Hari Raya Natal" }, { date: "2027-01-16", name: "Cuti" }],
        ...overrides,
    } satisfies ResponseHolidayListDTO,
    isLoading: false, isFetching: false, isError: false, refetch: vi.fn(),
});

function renderPage(permissions: string[] = [READ, MANAGE]) {
    const store = createStore();
    store.set(currentUserAtom, makeSession({ permissions }));
    return render(<Provider store={store}><HolidayPage /></Provider>);
}

beforeEach(() => { mocks.useHolidays.mockReturnValue(listOf()); });
afterEach(() => { vi.clearAllMocks(); });

test("uses standard-sized holiday headers and lets the name and left-aligned date wrap", () => {
    const { container } = renderPage();
    const date = screen.getByRole("cell", { name: "Jumat, 25 Des 2026" });
    expect(date.classList.contains("text-right")).toBe(false);
    expect(date.querySelector(".font-bold")).toBeTruthy();
    expect(container.querySelector('thead [class~="text-[9px]"]')).toBeNull();
    expect(date.classList.contains("whitespace-normal")).toBe(true);
    const nameCell = container.querySelector('tbody td[data-column-id="name"]');
    expect(nameCell?.classList.contains("whitespace-normal")).toBe(true);
});

describe("HolidayPage list", () => {
    test("shows the title, the description, and the rows with the weekday label", async () => {
        renderPage();
        expect(screen.getByRole("heading", { level: 1, name: "Hari Libur" })).toBeTruthy();
        expect(screen.getByText(/Hari libur tidak dihitung sebagai hari kerja/)).toBeTruthy();
        expect(await screen.findByText("Jumat, 25 Des 2026")).toBeTruthy();
        expect(screen.getByText("Sabtu, 16 Jan 2027 (akhir pekan)")).toBeTruthy();
        expect(screen.getByText("Hari Raya Natal")).toBeTruthy();
    });

    test("AB5: a name with markup renders as text", async () => {
        const evil = "<img src=x onerror=alert(1)>";
        mocks.useHolidays.mockReturnValue(listOf({ items: [{ date: "2026-12-25", name: evil }] }));
        const { container } = renderPage();
        expect(await screen.findByText(evil)).toBeTruthy();
        expect(container.querySelector("img")).toBeNull();
    });

    test("AC20: the Tahun select shows the selected year and the toolbar counts the rows", () => {
        renderPage();
        expect(screen.getByRole("combobox", { name: "Tahun" }).textContent).toContain("2026");
        expect(screen.getByText("(2)")).toBeTruthy();
    });

    test("AC20: an empty year shows the empty state with the year", () => {
        mocks.useHolidays.mockReturnValue(listOf({ year: 2028, items: [] }));
        renderPage();
        expect(screen.getByText("Belum ada hari libur tahun 2028")).toBeTruthy();
        expect(screen.getByText("Tambahkan hari libur nasional, cuti bersama, dan cuti perusahaan.")).toBeTruthy();
    });

    test("AC21 and AC22: one warning per missing year, also on an empty year, and none when the list is empty", () => {
        mocks.useHolidays.mockReturnValue(listOf({ missing_years: [2026, 2027], items: [] }));
        renderPage();
        expect(screen.getByText("Hari libur tahun 2026 belum diisi.")).toBeTruthy();
        expect(screen.getByText("Hari libur tahun 2027 belum diisi. Isi sebelum tahun itu dimulai.")).toBeTruthy();
        expect(screen.getByText("Belum ada hari libur tahun 2026")).toBeTruthy();
    });

    test("AC21: no warning when missing_years is empty", () => {
        renderPage();
        expect(screen.queryByText(/belum diisi/)).toBeNull();
    });

    test("an error shows the retry action", () => {
        mocks.useHolidays.mockReturnValue({ ...listOf(), data: undefined, isError: true });
        renderPage();
        expect(screen.getByText("Hari libur tidak dapat dimuat")).toBeTruthy();
        expect(screen.getByRole("button", { name: "Coba Lagi" })).toBeTruthy();
    });

    test("a reader without the manage key sees no action", async () => {
        renderPage([READ]);
        await screen.findByText("Jumat, 25 Des 2026");
        expect(screen.queryByRole("button", { name: /Tambah Hari Libur/ })).toBeNull();
        expect(screen.queryByRole("button", { name: /Ubah Nama/ })).toBeNull();
        expect(screen.queryByRole("button", { name: /^Hapus/ })).toBeNull();
    });
});

describe("HolidayPage dialog focus (holiday ui.md: focus starts in the first field)", () => {
    test("the add dialog puts focus on Tanggal Mulai", async () => {
        renderPage();
        fireEvent.click(screen.getByRole("button", { name: /Tambah Hari Libur/ }));
        const dialog = await screen.findByRole("dialog");
        // Read the focused element itself: a query by the test must not be able to move focus.
        await waitFor(() => {
            const focused = document.activeElement as HTMLElement | null;
            expect(dialog.contains(focused)).toBe(true);
            expect(focused?.tagName).toBe("BUTTON");
            expect(focused?.textContent).toMatch(/Tanggal mulai|Pilih tanggal/);
        });
    });

    test("the rename dialog puts focus on the name field", async () => {
        renderPage();
        fireEvent.click(await screen.findByRole("button", { name: "Ubah Nama Jumat, 25 Des 2026" }));
        const dialog = await screen.findByRole("dialog");
        await waitFor(() => {
            const focused = document.activeElement as HTMLInputElement | null;
            expect(dialog.contains(focused)).toBe(true);
            expect(focused?.tagName).toBe("INPUT");
            expect(focused?.value).toBe("Hari Raya Natal");
        });
    });
});

describe("HolidayPage accessible text is Indonesian (QA r2)", () => {
    test("the column pin buttons use the label of the column, not its English id", async () => {
        renderPage();
        await screen.findByText("Hari Raya Natal");
        const names = screen.getAllByRole("button").map((button) => button.getAttribute("aria-label") ?? "");
        expect(names.filter((name) => /^Atur pin (date|name|actions)$/.test(name))).toEqual([]);
        expect(names).toContain("Atur pin Nama");
    });

    test("the close button of a dialog says Tutup", async () => {
        renderPage();
        fireEvent.click(screen.getByRole("button", { name: /Tambah Hari Libur/ }));
        const dialog = await screen.findByRole("dialog");
        expect(within(dialog).getByText("Tutup", { selector: ".sr-only" })).toBeTruthy();
        expect(within(dialog).queryByText("Close")).toBeNull();
    });
});

describe("HolidayPage dialog focus return", () => {
    test("Escape on the delete confirmation returns focus to the Hapus button of the row (QA r2 keyboard)", async () => {
        renderPage();
        const trigger = await screen.findByRole("button", { name: "Hapus Jumat, 25 Des 2026" });
        trigger.focus();
        fireEvent.click(trigger);
        const dialog = await screen.findByRole("dialog");
        fireEvent.keyDown(dialog, { key: "Escape" });
        await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
        await waitFor(() => expect(document.activeElement).toBe(trigger));
    });

    test("Escape on the rename dialog returns focus to the Ubah Nama button of the row", async () => {
        renderPage();
        const trigger = await screen.findByRole("button", { name: "Ubah Nama Jumat, 25 Des 2026" });
        trigger.focus();
        fireEvent.click(trigger);
        const dialog = await screen.findByRole("dialog");
        fireEvent.keyDown(dialog, { key: "Escape" });
        await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
        await waitFor(() => expect(document.activeElement).toBe(trigger));
    });

    test("Escape on the add dialog returns focus to the Tambah Hari Libur button (QA r2)", async () => {
        renderPage();
        const trigger = screen.getByRole("button", { name: /Tambah Hari Libur/ });
        trigger.focus();
        fireEvent.click(trigger);
        const dialog = await screen.findByRole("dialog");
        fireEvent.keyDown(dialog, { key: "Escape" });
        await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
        await waitFor(() => expect(document.activeElement).toBe(trigger));
    });
});

describe("HolidayPage add dialog picker month (holiday ui.md: the picker opens at the selected year)", () => {
    afterEach(() => { vi.useRealTimers(); });

    async function openStartPicker(year: number) {
        vi.useFakeTimers({ toFake: ["Date"] });
        vi.setSystemTime(new Date(2026, 11, 17, 10));
        mocks.useHolidays.mockReturnValue(listOf({ year }));
        renderPage();
        fireEvent.click(screen.getByRole("button", { name: /Tambah Hari Libur/ }));
        const dialog = await screen.findByRole("dialog");
        fireEvent.click(within(dialog).getByRole("button", { name: "Tanggal mulai" }));
    }

    test("a year that is not the current year opens at its first month", async () => {
        await openStartPicker(2027);
        expect(await screen.findByText(/Januari 2027/)).toBeTruthy();
    });

    test("the current year opens at the current month", async () => {
        await openStartPicker(2026);
        expect(await screen.findByText(/Desember 2026/)).toBeTruthy();
    });

    test("a year that is not a number falls back to the current month and does not break the picker", async () => {
        await openStartPicker(Number.NaN);
        expect(await screen.findByRole("grid", { name: /Desember 2026/ })).toBeTruthy();
    });

    test("the end picker opens at the month of the picked start date", async () => {
        await openStartPicker(2026);
        fireEvent.click(await screen.findByRole("button", { name: /bulan berikutnya|next month/i }));
        expect(await screen.findByText(/Januari 2027/)).toBeTruthy();
        const day = screen.getAllByRole("gridcell").find((cell) => cell.textContent === "20");
        fireEvent.click(within(day as HTMLElement).getByRole("button"));
        const dialog = screen.getByRole("dialog");
        fireEvent.click(within(dialog).getByRole("button", { name: "Tanggal selesai (opsional)" }));
        // The month grid is named by its month, so the text of the start button (a date in January) cannot match it.
        expect(await screen.findByRole("grid", { name: /Januari 2027/ })).toBeTruthy();
        expect(screen.queryByRole("grid", { name: /Desember 2026/ })).toBeNull();
    });
});

describe("HolidayPage add dialog", () => {
    async function openAndFill() {
        renderPage();
        fireEvent.click(screen.getByRole("button", { name: /Tambah Hari Libur/ }));
        const dialog = await screen.findByRole("dialog");
        fireEvent.click(within(dialog).getByRole("button", { name: "Tanggal mulai" }));
        const day = (await screen.findAllByRole("gridcell")).find((cell) => cell.textContent === "15");
        fireEvent.click(within(day as HTMLElement).getByRole("button"));
        fireEvent.change(within(dialog).getByRole("textbox"), { target: { value: "Cuti Bersama" } });
        return dialog;
    }

    test("AC3 and AC4: sends a date-only string and no end date", async () => {
        mocks.create.mockResolvedValue({ items: [] });
        const dialog = await openAndFill();
        fireEvent.click(within(dialog).getByRole("button", { name: "Tambah" }));
        await waitFor(() => expect(mocks.create).toHaveBeenCalled());
        const body = mocks.create.mock.calls[0]?.[0] as Record<string, unknown>;
        expect(body.start_date).toMatch(/^\d{4}-\d{2}-15$/);
        expect(body.name).toBe("Cuti Bersama");
        expect("end_date" in body).toBe(false);
    });

    test("AC7: a 409 shows the taken dates at Tanggal Mulai", async () => {
        mocks.create.mockRejectedValue(new ApiClientError(409, "x", { code: "HOLIDAY_DATE_TAKEN", details: { dates: ["2026-12-25"] } }));
        const dialog = await openAndFill();
        fireEvent.click(within(dialog).getByRole("button", { name: "Tambah" }));
        expect(await within(dialog).findByText("Tanggal berikut sudah tercatat sebagai hari libur: 25 Des 2026.")).toBeTruthy();
    });

    test("an empty form names the required fields and sends nothing", async () => {
        renderPage();
        fireEvent.click(screen.getByRole("button", { name: /Tambah Hari Libur/ }));
        const dialog = await screen.findByRole("dialog");
        fireEvent.click(within(dialog).getByRole("button", { name: "Tambah" }));
        expect(await within(dialog).findByText("Tanggal Mulai wajib diisi.")).toBeTruthy();
        expect(mocks.create).not.toHaveBeenCalled();
    });
});

describe("HolidayPage rename and delete", () => {
    test("AC12: the rename dialog is prefilled and sends the name only", async () => {
        mocks.rename.mockResolvedValue({});
        renderPage();
        fireEvent.click(await screen.findByRole("button", { name: "Ubah Nama Jumat, 25 Des 2026" }));
        const dialog = await screen.findByRole("dialog");
        const input = within(dialog).getByRole("textbox") as HTMLInputElement;
        expect(input.value).toBe("Hari Raya Natal");
        expect(within(dialog).getByText(/Jumat, 25 Des 2026/)).toBeTruthy();
        fireEvent.change(input, { target: { value: "Natal" } });
        fireEvent.click(within(dialog).getByRole("button", { name: "Simpan" }));
        await waitFor(() => expect(mocks.rename).toHaveBeenCalledWith({ date: "2026-12-25", body: { name: "Natal" } }));
    });

    test("AC13: the confirm names the date and the name, and Hapus deletes that date", async () => {
        mocks.remove.mockResolvedValue({ date: "2026-12-25" });
        renderPage();
        fireEvent.click(await screen.findByRole("button", { name: "Hapus Jumat, 25 Des 2026" }));
        const dialog = await screen.findByRole("dialog");
        expect(within(dialog).getByText("Hapus hari libur Jumat, 25 Des 2026?")).toBeTruthy();
        expect(within(dialog).getByText(/Hari Raya Natal tidak lagi dihitung sebagai hari libur/)).toBeTruthy();
        fireEvent.click(within(dialog).getByRole("button", { name: "Hapus" }));
        await waitFor(() => expect(mocks.remove).toHaveBeenCalledWith("2026-12-25"));
    });

    test("AC13: Batal deletes nothing", async () => {
        renderPage();
        fireEvent.click(await screen.findByRole("button", { name: "Hapus Jumat, 25 Des 2026" }));
        fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Batal" }));
        expect(mocks.remove).not.toHaveBeenCalled();
    });
});
