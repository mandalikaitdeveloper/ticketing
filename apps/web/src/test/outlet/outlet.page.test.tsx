/** @vitest-environment jsdom */
import type { ReactNode } from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { QueryOutletListDTO, ResponseOutletDTO, ResponseOutletListDTO } from "@ticketing/shared/outlet/outlet.schema";
import { ApiClientError } from "@/lib/api";

// FQ03: a component test mocks the feature hook module, the boundary below the component.
const tableState = {
    searchInput: "",
    setSearch: vi.fn(),
    queryParams: { page: 1, take: 25, sortBy: "updated_at", sortOrder: "desc" } as QueryOutletListDTO,
    hasCriteria: false,
    setType: vi.fn(),
    setSort: vi.fn(),
    setPage: vi.fn(),
    setPageSize: vi.fn(),
    recoverPage: vi.fn(),
    resetAll: vi.fn(),
};
type ListState = {
    data: ResponseOutletListDTO | undefined;
    error: unknown;
    isError: boolean;
    isLoading: boolean;
    isFetching: boolean;
    isPlaceholderData: boolean;
    outOfRange: number | null;
    refetch: () => Promise<unknown>;
};
let listState: ListState;
let access: "pending" | "allowed" | "denied";
// The router loader starts the request before the component query does.
let routerLoading = false;
const useOutletsMock = vi.fn();

vi.mock("@/features/outlet/use.outlet", () => ({
    useOutletTableState: () => tableState,
    useOutletAccess: () => access,
    useOutlets: (...args: unknown[]) => {
        useOutletsMock(...args);
        return listState;
    },
}));
vi.mock("@tanstack/react-router", async (importOriginal) => {
    const actual = await importOriginal<typeof import("@tanstack/react-router")>();
    return {
        ...actual,
        Link: ({ children, params }: { children: ReactNode; params?: { code: string } }) => (
            <a href={`/outlet/${params?.code ?? ""}`}>{children}</a>
        ),
        useRouterState: ({ select }: { select: (state: { isLoading: boolean }) => unknown }) =>
            select({ isLoading: routerLoading }),
    };
});

import { OutletListPage } from "@/features/outlet/components";

const row = (overrides: Partial<ResponseOutletDTO> = {}): ResponseOutletDTO => ({
    slug: "outlet-satu",
    code: "OUT-001",
    name: "Outlet Satu",
    type: "RETAIL",
    phone: "021-555",
    updated_at: new Date("2026-11-01T03:00:00.000Z"),
    suppliers: [{ slug: "gudang-jakarta", name: "Gudang Jakarta", priority: 1 }],
    ...overrides,
});

const rows = (n: number) =>
    Array.from({ length: n }, (_, i) => row({ slug: `outlet-${i}`, code: `OUT-${i}`, name: `Outlet ${i}` }));

const loaded = (
    items: ResponseOutletDTO[],
    meta: { page?: number; take?: number; total?: number } = {},
): ListState => {
    const page = meta.page ?? 1;
    const take = meta.take ?? 25;
    return {
        data: {
            items,
            total: meta.total ?? items.length,
            page,
            take,
            query: { page, take, sortBy: "updated_at", sortOrder: "desc" },
        },
        error: null,
        isError: false,
        isLoading: false,
        isFetching: false,
        isPlaceholderData: false,
        outOfRange: null,
        refetch: vi.fn().mockResolvedValue(undefined),
    };
};

const THREE_SUPPLIERS = [
    { slug: "gudang-jakarta", name: "Gudang Jakarta", priority: 1 },
    { slug: "gudang-bandung", name: "Gudang Bandung", priority: 2 },
    { slug: "gudang-surabaya", name: "Gudang Surabaya", priority: 5 },
];

const skeletons = (container: HTMLElement) => container.querySelectorAll("[data-slot=skeleton]");
const button = (name: string | RegExp) => screen.getByRole("button", { name }) as HTMLButtonElement;
const combobox = (name: string) => screen.getByRole("combobox", { name }) as HTMLButtonElement;
const bodyCells = () => within(screen.getAllByRole("row")[1]).getAllByRole("cell");

beforeAll(() => {
    // jsdom has no ResizeObserver or scrollIntoView; the table virtualizer and Radix need them.
    globalThis.ResizeObserver ??= class {
        observe() {}
        unobserve() {}
        disconnect() {}
    };
    Element.prototype.scrollIntoView ??= () => {};
});

beforeEach(() => {
    access = "allowed";
    routerLoading = false;
    listState = loaded([row()]);
    tableState.searchInput = "";
    tableState.queryParams = { page: 1, take: 25, sortBy: "updated_at", sortOrder: "desc" };
    tableState.hasCriteria = false;
});

afterEach(() => {
    vi.clearAllMocks();
});

describe("OutletListPage result", () => {
    it("shows the title Outlet as the only h1", () => {
        render(<OutletListPage />);
        expect(screen.getAllByRole("heading", { level: 1 }).map((heading) => heading.textContent)).toEqual(["Outlet"]);
    });

    it("shows the columns in the order of ui.md (AC1)", () => {
        render(<OutletListPage />);
        expect(screen.getAllByRole("columnheader").map((header) => header.textContent?.trim())).toEqual([
            "Kode",
            "Nama Outlet",
            "Tipe",
            "Pemasok (FG)",
            "Telepon",
            "Diperbarui",
        ]);
    });

    it("shows code, name, slug, type badge, first supplier, phone, and updated date on a row (AC1, AC3)", () => {
        render(<OutletListPage />);
        const cells = bodyCells();
        expect(cells[0].textContent).toBe("OUT-001");
        expect(within(cells[1]).getByText("Outlet Satu")).toBeTruthy();
        expect(within(cells[1]).getByText("outlet-satu")).toBeTruthy();
        expect(cells[2].textContent).toBe("Retail");
        expect(cells[3].textContent).toBe("Gudang Jakarta");
        expect(cells[4].textContent).toBe("021-555");
        expect(cells[5].textContent).toMatch(/1 Nov 2026/);
    });

    it("labels the type badge Retail, Online, or Pop-up (AC1)", () => {
        listState = loaded([row({ type: "ONLINE" }), row({ code: "OUT-002", slug: "o2", type: "POPUP" })]);
        render(<OutletListPage />);
        const rowsOfTable = screen.getAllByRole("row");
        expect(within(rowsOfTable[1]).getAllByRole("cell")[2].textContent).toBe("Online");
        expect(within(rowsOfTable[2]).getAllByRole("cell")[2].textContent).toBe("Pop-up");
    });

    it("shows a dash for an empty phone and for a row without a supplier (AC8)", () => {
        listState = loaded([row({ phone: null, suppliers: [] })]);
        render(<OutletListPage />);
        const cells = bodyCells();
        expect(cells[3].textContent).toBe("–");
        expect(cells[4].textContent).toBe("–");
    });

    it("links the Kode of each row to its detail by code (AC3)", () => {
        listState = loaded(rows(3));
        render(<OutletListPage />);
        const links = screen.getAllByRole("link", { name: /^OUT-/ });
        expect(links.map((link) => link.getAttribute("href"))).toEqual(["/outlet/OUT-0", "/outlet/OUT-1", "/outlet/OUT-2"]);
    });

    it("labels the updated date with the tooltip Diperbarui and shows no updated_by (BR12)", async () => {
        render(<OutletListPage />);
        fireEvent.focus(screen.getByText(/1 Nov 2026/));
        expect((await screen.findAllByText("Diperbarui")).length).toBeGreaterThan(0);
        expect(screen.queryByText(/updated_by|Diperbarui Oleh/i)).toBeNull();
    });

    it("shows the title Daftar Outlet with the total in the list toolbar (AC13)", () => {
        listState = loaded(rows(12), { total: 32 });
        render(<OutletListPage />);
        const toolbar = within(screen.getByRole("group", { name: "Toolbar Daftar Outlet" }));
        expect(toolbar.getByRole("heading", { level: 2, name: /Daftar Outlet/ })).toBeTruthy();
        expect(toolbar.getByText("(32)").getAttribute("aria-live")).toBe("polite");
    });

    it("shows no total in the toolbar while nothing is loaded", () => {
        listState = { ...loaded([]), data: undefined, isLoading: true, isFetching: true };
        render(<OutletListPage />);
        expect(screen.queryByText(/^\(\d+\)$/)).toBeNull();
    });
});

describe("OutletListPage header sort (AC11)", () => {
    it.each([
        ["Kode", "code"],
        ["Nama Outlet", "name"],
        ["Tipe", "type"],
        ["Diperbarui", "updated_at"],
    ])("sorts by %s through the table state", (label, key) => {
        render(<OutletListPage />);
        const header = screen.getAllByRole("columnheader").find((cell) => cell.textContent?.trim() === label) as HTMLElement;
        // The header also holds the column pin control: pick the sort button by its name.
        fireEvent.click(within(header).getByRole("button", { name: label }));
        expect(tableState.setSort).toHaveBeenCalledWith(key);
    });

    it("gives Pemasok (FG) and Telepon no sort control", () => {
        render(<OutletListPage />);
        for (const label of ["Pemasok (FG)", "Telepon"]) {
            const header = screen.getAllByRole("columnheader").find((cell) => cell.textContent?.trim() === label) as HTMLElement;
            expect(within(header).queryByRole("button", { name: label })).toBeNull();
        }
    });

    it("has no separate sort select", () => {
        render(<OutletListPage />);
        expect(screen.queryByRole("combobox", { name: "Urutkan" })).toBeNull();
    });
});

describe("OutletListPage supplier popover (AC19)", () => {
    it("shows the first supplier and no +N trigger when there is one supplier", () => {
        render(<OutletListPage />);
        expect(screen.queryByRole("button", { name: /pemasok lainnya/ })).toBeNull();
    });

    it("shows the first supplier with +N for the rest", () => {
        listState = loaded([row({ suppliers: THREE_SUPPLIERS })]);
        render(<OutletListPage />);
        expect(bodyCells()[3].textContent).toContain("Gudang Jakarta");
        expect(button("+2 pemasok lainnya").textContent).toBe("+2");
    });

    it("opens by click with every supplier and its priority in the order sent, and no link inside", async () => {
        listState = loaded([row({ suppliers: THREE_SUPPLIERS })]);
        render(<OutletListPage />);
        fireEvent.click(button("+2 pemasok lainnya"));
        const popover = await screen.findByRole("dialog", { name: "Gudang Pemasok" });
        const items = within(popover).getAllByRole("listitem");
        expect(items.map((item) => item.textContent)).toEqual([
            "Gudang JakartaPrioritas 1",
            "Gudang BandungPrioritas 2",
            "Gudang SurabayaPrioritas 5",
        ]);
        expect(within(popover).queryByRole("link")).toBeNull();
    });

    it("uses a real button as the trigger, so Enter and Space open it, and Escape closes it", async () => {
        listState = loaded([row({ suppliers: THREE_SUPPLIERS })]);
        render(<OutletListPage />);
        const trigger = button("+2 pemasok lainnya");
        expect(trigger.tagName).toBe("BUTTON");
        expect(trigger.getAttribute("type")).toBe("button");
        expect(trigger.getAttribute("aria-haspopup")).toBe("dialog");
        fireEvent.click(trigger);
        const popover = await screen.findByRole("dialog", { name: "Gudang Pemasok" });
        fireEvent.keyDown(popover, { key: "Escape" });
        await waitFor(() => expect(screen.queryByRole("dialog", { name: "Gudang Pemasok" })).toBeNull());
    });
});

describe("OutletListPage filters", () => {
    it("sends the typed text to setSearch (AC9)", () => {
        render(<OutletListPage />);
        fireEvent.change(screen.getByRole("textbox", { name: "Cari nama atau kode outlet" }), { target: { value: "mall" } });
        expect(tableState.setSearch).toHaveBeenCalledWith("mall");
    });

    it("shows the typed text from the table state", () => {
        tableState.searchInput = "bandung";
        render(<OutletListPage />);
        expect((screen.getByRole("textbox", { name: "Cari nama atau kode outlet" }) as HTMLInputElement).value).toBe(
            "bandung",
        );
    });

    it("offers the type chips Semua, Retail, Online, and Pop-up and marks the active one (AC10)", () => {
        tableState.queryParams = { ...tableState.queryParams, type: "ONLINE" };
        render(<OutletListPage />);
        const chips = within(screen.getByRole("group", { name: "Tipe Outlet" })).getAllByRole("button");
        expect(chips.map((chip) => chip.textContent)).toEqual(["Semua", "Retail", "Online", "Pop-up"]);
        expect(chips.map((chip) => chip.getAttribute("aria-pressed"))).toEqual(["false", "false", "true", "false"]);
    });

    it("applies a type chip at once and Semua clears the type (AC10)", () => {
        tableState.queryParams = { ...tableState.queryParams, type: "ONLINE" };
        render(<OutletListPage />);
        fireEvent.click(button("Pop-up"));
        expect(tableState.setType).toHaveBeenLastCalledWith("POPUP");
        fireEvent.click(button("Semua"));
        expect(tableState.setType).toHaveBeenLastCalledWith(undefined);
    });

    it("hides Atur Ulang while no criterion is active (AC16)", () => {
        render(<OutletListPage />);
        expect(screen.queryByRole("button", { name: /Atur Ulang/ })).toBeNull();
    });

    it("shows Atur Ulang while a criterion is active and resets on click (AC16)", () => {
        tableState.hasCriteria = true;
        render(<OutletListPage />);
        fireEvent.click(button(/Atur Ulang/));
        expect(tableState.resetAll).toHaveBeenCalledTimes(1);
    });

    it("reloads the current page with Muat Ulang in the list toolbar (AC21)", () => {
        render(<OutletListPage />);
        const toolbar = within(screen.getByRole("group", { name: "Toolbar Daftar Outlet" }));
        fireEvent.click(toolbar.getByRole("button", { name: "Muat Ulang" }));
        expect(listState.refetch).toHaveBeenCalledTimes(1);
    });

    it("disables Muat Ulang while a request runs", () => {
        listState = { ...loaded([row()]), isFetching: true };
        render(<OutletListPage />);
        expect(button("Muat Ulang").disabled).toBe(true);
    });
});

describe("OutletListPage pagination", () => {
    it("shows 26-32 of 32, page 2 of 2, and disables Berikutnya and Terakhir (AC13)", () => {
        listState = loaded(rows(7), { page: 2, take: 25, total: 32 });
        tableState.queryParams = { ...tableState.queryParams, page: 2 };
        render(<OutletListPage />);
        expect(screen.getByText(/Menampilkan/).textContent).toBe("Menampilkan 26-32 dari 32");
        expect(
            screen.getAllByText((_, element) => element?.tagName === "DIV" && element.textContent === "2 / 2").length,
        ).toBeGreaterThan(0);
        expect(button("Halaman berikutnya").disabled).toBe(true);
        expect(button("Halaman terakhir").disabled).toBe(true);
        expect(button("Halaman sebelumnya").disabled).toBe(false);
    });

    it("changes the page and shows the page size through the table state (AC15)", () => {
        listState = loaded(rows(25), { page: 1, take: 25, total: 32 });
        render(<OutletListPage />);
        fireEvent.click(button("Halaman berikutnya"));
        expect(tableState.setPage).toHaveBeenCalledWith(2);
        expect(combobox("Jumlah baris per halaman").textContent).toContain("25");
    });
});

describe("OutletListPage states", () => {
    it("shows a skeleton while the first page loads", () => {
        listState = { ...loaded([]), data: undefined, isLoading: true, isFetching: true };
        const { container } = render(<OutletListPage />);
        expect(skeletons(container).length).toBeGreaterThan(0);
        expect(screen.queryByText("Belum Ada Outlet")).toBeNull();
    });

    it("shows a skeleton, not an empty state, while a changed criterion loads after zero results", () => {
        listState = { ...loaded([], { total: 0 }), isPlaceholderData: true, isFetching: true };
        const { container } = render(<OutletListPage />);
        expect(skeletons(container).length).toBeGreaterThan(0);
        expect(screen.queryByText("Outlet Tidak Ditemukan")).toBeNull();
    });

    it("shows Belum Ada Outlet when ERP has no outlet", () => {
        listState = loaded([], { total: 0 });
        render(<OutletListPage />);
        expect(screen.getByText("Belum Ada Outlet")).toBeTruthy();
        expect(screen.getByText("Outlet dari ERP akan tampil di sini.")).toBeTruthy();
    });

    it("shows Outlet Tidak Ditemukan and keeps the controls when no row matches (AC9)", () => {
        listState = loaded([], { total: 0 });
        tableState.hasCriteria = true;
        tableState.queryParams = { ...tableState.queryParams, search: "zzz" };
        render(<OutletListPage />);
        expect(screen.getByText("Outlet Tidak Ditemukan")).toBeTruthy();
        expect(screen.getByText("Ubah kata kunci atau tipe, atau klik Atur Ulang.")).toBeTruthy();
        expect(screen.getByRole("textbox", { name: "Cari nama atau kode outlet" })).toBeTruthy();
        expect(screen.getByRole("group", { name: "Tipe Outlet" })).toBeTruthy();
        expect(button(/Atur Ulang/)).toBeTruthy();
    });

    it("treats a non-default sort as a criterion for the no-match text", () => {
        listState = loaded([], { total: 0 });
        tableState.queryParams = { ...tableState.queryParams, sortBy: "code", sortOrder: "asc" };
        render(<OutletListPage />);
        expect(screen.getByText("Outlet Tidak Ditemukan")).toBeTruthy();
    });

    it("shows the failure Alert with Coba Lagi that repeats the read, and never the error message (AC21)", () => {
        listState = { ...loaded([]), data: undefined, isError: true, error: new ApiClientError(503, "ERP tidak tersedia") };
        render(<OutletListPage />);
        expect(screen.getByText("Outlet Gagal Dimuat")).toBeTruthy();
        expect(screen.queryByText("ERP tidak tersedia")).toBeNull();
        fireEvent.click(button("Coba Lagi"));
        expect(listState.refetch).toHaveBeenCalledTimes(1);
    });

    it("keeps the previous rows on screen and marks the table region busy while criteria or page change", () => {
        listState = { ...loaded([row()]), isPlaceholderData: true, isFetching: true };
        const { container } = render(<OutletListPage />);
        expect(screen.getByRole("link", { name: "OUT-001" })).toBeTruthy();
        expect(container.querySelector("[aria-busy=true]")?.querySelector("table, [role=table]")).toBeTruthy();
        expect(skeletons(container)).toHaveLength(0);
    });

    it("shows a skeleton while an out-of-range page recovers (AC21)", () => {
        listState = { ...loaded([], { page: 3, total: 20 }), outOfRange: 1 };
        const { container } = render(<OutletListPage />);
        expect(skeletons(container).length).toBeGreaterThan(0);
        expect(screen.queryByText("Outlet Tidak Ditemukan")).toBeNull();
    });

    it("hands the recovery callback to the read only for an allowed user", () => {
        render(<OutletListPage />);
        expect(useOutletsMock.mock.calls[0]).toEqual([
            tableState.queryParams,
            { enabled: true, onOutOfRange: tableState.recoverPage },
        ]);
    });
});

describe("OutletListPage access (AC5)", () => {
    it("shows a skeleton and sends no request while the user is not loaded", () => {
        access = "pending";
        const { container } = render(<OutletListPage />);
        expect(skeletons(container).length).toBeGreaterThan(0);
        expect(useOutletsMock.mock.calls[0][1]).toMatchObject({ enabled: false });
    });

    it("shows Akses Ditolak and hides the data and every control for a user without the key", () => {
        access = "denied";
        render(<OutletListPage />);
        expect(screen.getByText("Akses Ditolak")).toBeTruthy();
        expect(screen.queryByText("Outlet Satu")).toBeNull();
        expect(screen.queryByRole("textbox")).toBeNull();
        expect(screen.queryByRole("button", { name: "Muat Ulang" })).toBeNull();
        expect(screen.queryByRole("button", { name: "Coba Lagi" })).toBeNull();
        expect(useOutletsMock.mock.calls[0][1]).toMatchObject({ enabled: false });
    });

    it("shows Akses Ditolak when the API answers 403, with no retry", () => {
        listState = { ...loaded([]), data: undefined, isError: true, error: new ApiClientError(403, "Forbidden") };
        render(<OutletListPage />);
        expect(screen.getByText("Akses Ditolak")).toBeTruthy();
        expect(screen.queryByText("Forbidden")).toBeNull();
        expect(screen.queryByRole("button", { name: "Coba Lagi" })).toBeNull();
    });

    it("shows the same Akses Ditolak view for a 401", () => {
        listState = { ...loaded([]), data: undefined, isError: true, error: new ApiClientError(401, "Unauthorized") };
        render(<OutletListPage />);
        expect(screen.getByText("Akses Ditolak")).toBeTruthy();
    });
});
