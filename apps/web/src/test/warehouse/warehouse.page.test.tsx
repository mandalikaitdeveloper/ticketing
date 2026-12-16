/** @vitest-environment jsdom */
import type { ReactNode } from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { QueryWarehouseListDTO, ResponseWarehouseDTO, ResponseWarehouseListDTO } from "@ticketing/shared/warehouse/warehouse.schema";
import { ApiClientError } from "@/lib/api";

// FQ03: a component test mocks the feature hook module, the boundary below the component.
const tableState = {
    searchInput: "",
    setSearch: vi.fn(),
    queryParams: { page: 1, take: 25, sortBy: "updated_at", sortOrder: "desc" } as QueryWarehouseListDTO,
    hasCriteria: false,
    setType: vi.fn(),
    setSort: vi.fn(),
    setPage: vi.fn(),
    setPageSize: vi.fn(),
    recoverPage: vi.fn(),
    resetAll: vi.fn(),
};
type ListState = {
    data: ResponseWarehouseListDTO | undefined;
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
const useWarehousesMock = vi.fn();

vi.mock("@/features/warehouse/use.warehouse", () => ({
    useWarehouseTableState: () => tableState,
    useWarehouseAccess: () => access,
    useWarehouses: (...args: unknown[]) => {
        useWarehousesMock(...args);
        return listState;
    },
}));
vi.mock("@tanstack/react-router", async (importOriginal) => {
    const actual = await importOriginal<typeof import("@tanstack/react-router")>();
    return {
        ...actual,
        Link: ({ children, params }: { children: ReactNode; params?: { slug: string } }) => (
            <a href={`/warehouse/${params?.slug ?? ""}`}>{children}</a>
        ),
        useRouterState: ({ select }: { select: (state: { isLoading: boolean }) => unknown }) =>
            select({ isLoading: routerLoading }),
    };
});

import { WarehouseListPage } from "@/features/warehouse/components";

const row = (overrides: Partial<ResponseWarehouseDTO> = {}): ResponseWarehouseDTO => ({
    slug: "gudang-jakarta",
    name: "Gudang Jakarta",
    type: ["FINISH_GOODS"],
    address: "Jl. Industri No. 1, Jakarta",
    latitude: -6.2,
    longitude: 106.8,
    updated_at: new Date("2026-11-01T03:00:00.000Z"),
    ...overrides,
});

const rows = (n: number) => Array.from({ length: n }, (_, i) => row({ slug: `gudang-${i}`, name: `Gudang ${i}` }));

const loaded = (
    items: ResponseWarehouseDTO[],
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

// The skeleton is aria-hidden; the filter row sits in a card too, so count the skeleton cards only.
const skeletonCards = (container: HTMLElement) => container.querySelectorAll("[aria-hidden=true] > [data-slot=card]");

const button = (name: string | RegExp) => screen.getByRole("button", { name }) as HTMLButtonElement;
const combobox = (name: string) => screen.getByRole("combobox", { name }) as HTMLButtonElement;

beforeAll(() => {
    // jsdom has no ResizeObserver or scrollIntoView; cmdk and Radix need them.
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

describe("WarehouseListPage result", () => {
    it("shows the title Gudang as the only h1", () => {
        render(<WarehouseListPage />);
        expect(screen.getAllByRole("heading", { level: 1 }).map((heading) => heading.textContent)).toEqual(["Gudang"]);
    });

    it("shows name, slug, type badges, address, coordinates, and updated date on a card (AC1)", () => {
        listState = loaded([row({ type: ["FINISH_GOODS", "RAW_MATERIAL"] })]);
        render(<WarehouseListPage />);
        const heading = screen.getByRole("heading", { level: 3, name: "Gudang Jakarta" });
        // The type chips repeat the type names: scope the badges to the card.
        const card = within(heading.closest("[data-slot=card]") as HTMLElement);
        expect(card.getByText("gudang-jakarta")).toBeTruthy();
        expect(card.getByText("Finished Goods")).toBeTruthy();
        expect(card.getByText("Raw Material")).toBeTruthy();
        expect(card.getByText("Jl. Industri No. 1, Jakarta")).toBeTruthy();
        expect(card.getByText("-6.2, 106.8")).toBeTruthy();
        expect(card.getByText(/1 Nov 2026/)).toBeTruthy();
    });

    it("shows a dash for a missing address and incomplete coordinates", () => {
        listState = loaded([row({ address: null, latitude: null, longitude: null })]);
        render(<WarehouseListPage />);
        expect(screen.getAllByText("-").length).toBe(2);
    });

    it("labels the updated date with the tooltip Diperbarui and shows no updated_by", async () => {
        render(<WarehouseListPage />);
        fireEvent.focus(screen.getByText(/1 Nov 2026/));
        expect((await screen.findAllByText("Diperbarui")).length).toBeGreaterThan(0);
        expect(screen.queryByText(/updated_by|Diperbarui Oleh/i)).toBeNull();
    });

    it("gives every card a Detail button that opens its slug (AC3)", () => {
        listState = loaded(rows(3));
        render(<WarehouseListPage />);
        const links = screen.getAllByRole("link", { name: "Detail" });
        expect(links.map((link) => link.getAttribute("href"))).toEqual([
            "/warehouse/gudang-0",
            "/warehouse/gudang-1",
            "/warehouse/gudang-2",
        ]);
    });

    it("renders the cards in a 1, 2, and 3 column grid", () => {
        listState = loaded(rows(2));
        render(<WarehouseListPage />);
        const grid = screen.getAllByRole("heading", { level: 3 })[0].closest("[data-slot=card]")?.parentElement;
        expect(grid?.className).toContain("grid-cols-1");
        expect(grid?.className).toContain("sm:grid-cols-2");
        expect(grid?.className).toContain("xl:grid-cols-3");
    });

    it("shows the title Daftar Gudang with the total in the list toolbar", () => {
        listState = loaded(rows(12), { total: 63 });
        render(<WarehouseListPage />);
        const toolbar = within(screen.getByRole("group", { name: "Toolbar Daftar Gudang" }));
        expect(toolbar.getByRole("heading", { level: 2, name: /Daftar Gudang/ })).toBeTruthy();
        expect(toolbar.getByText("(63)").getAttribute("aria-live")).toBe("polite");
    });

    it("shows no total in the toolbar while nothing is loaded", () => {
        listState = { ...loaded([]), data: undefined, isLoading: true, isFetching: true };
        render(<WarehouseListPage />);
        expect(screen.queryByText(/^\(\d+\)$/)).toBeNull();
    });
});

describe("WarehouseListPage filters", () => {
    it("sends the typed text to setSearch (AC9)", () => {
        render(<WarehouseListPage />);
        fireEvent.change(screen.getByRole("textbox", { name: "Cari nama gudang" }), { target: { value: "jakarta" } });
        expect(tableState.setSearch).toHaveBeenCalledWith("jakarta");
    });

    it("shows the typed text from the table state", () => {
        tableState.searchInput = "bandung";
        render(<WarehouseListPage />);
        expect((screen.getByRole("textbox", { name: "Cari nama gudang" }) as HTMLInputElement).value).toBe("bandung");
    });

    it("offers the type chips Semua, Finished Goods, and Raw Material and marks the active one (AC10)", () => {
        tableState.queryParams = { ...tableState.queryParams, type: "RAW_MATERIAL" };
        render(<WarehouseListPage />);
        const group = screen.getByRole("group", { name: "Tipe Gudang" });
        const chips = within(group).getAllByRole("button");
        expect(chips.map((chip) => chip.textContent)).toEqual(["Semua", "Finished Goods", "Raw Material"]);
        expect(chips.map((chip) => chip.getAttribute("aria-pressed"))).toEqual(["false", "false", "true"]);
    });

    it("applies a type chip at once and Semua clears the type", () => {
        tableState.queryParams = { ...tableState.queryParams, type: "RAW_MATERIAL" };
        render(<WarehouseListPage />);
        fireEvent.click(button("Finished Goods"));
        expect(tableState.setType).toHaveBeenLastCalledWith("FINISH_GOODS");
        fireEvent.click(button("Semua"));
        expect(tableState.setType).toHaveBeenLastCalledWith(undefined);
    });

    it("lists the six sort options in the order of ui.md and shows the active one (AC11)", async () => {
        render(<WarehouseListPage />);
        expect(combobox("Urutkan").textContent).toContain("Terbaru Diperbarui");
        fireEvent.click(combobox("Urutkan"));
        await waitFor(() => expect(screen.getAllByRole("option")).toHaveLength(6));
        expect(screen.getAllByRole("option").map((option) => option.textContent?.trim())).toEqual([
            "Nama (A-Z)",
            "Nama (Z-A)",
            "Terbaru Diperbarui",
            "Terlama Diperbarui",
            "Terbaru Dibuat",
            "Terlama Dibuat",
        ]);
    });

    it("applies a sort option at once", async () => {
        render(<WarehouseListPage />);
        fireEvent.click(combobox("Urutkan"));
        await waitFor(() => expect(screen.getAllByRole("option")).toHaveLength(6));
        fireEvent.click(screen.getByRole("option", { name: "Nama (A-Z)" }));
        expect(tableState.setSort).toHaveBeenCalledWith("name:asc");
    });

    it("hides Atur Ulang while no criterion is active (AC16)", () => {
        render(<WarehouseListPage />);
        expect(screen.queryByRole("button", { name: /Atur Ulang/ })).toBeNull();
    });

    it("shows Atur Ulang while a criterion is active and resets on click (AC16)", () => {
        tableState.hasCriteria = true;
        render(<WarehouseListPage />);
        fireEvent.click(button(/Atur Ulang/));
        expect(tableState.resetAll).toHaveBeenCalledTimes(1);
    });

    it("reloads the current page with Muat Ulang in the list toolbar", () => {
        render(<WarehouseListPage />);
        const toolbar = within(screen.getByRole("group", { name: "Toolbar Daftar Gudang" }));
        fireEvent.click(toolbar.getByRole("button", { name: "Muat Ulang" }));
        expect(listState.refetch).toHaveBeenCalledTimes(1);
    });

    it("disables Muat Ulang while a request runs", () => {
        listState = { ...loaded([row()]), isFetching: true };
        render(<WarehouseListPage />);
        expect(button("Muat Ulang").disabled).toBe(true);
    });
});

describe("WarehouseListPage pagination", () => {
    it("shows 51-63 of 63, page 3 of 3, and disables Berikutnya and Terakhir (AC13)", () => {
        listState = loaded(rows(13), { page: 3, take: 25, total: 63 });
        tableState.queryParams = { ...tableState.queryParams, page: 3 };
        render(<WarehouseListPage />);
        expect(screen.getByText(/Menampilkan/).textContent).toBe("Menampilkan 51-63 dari 63");
        // The indicator div and its wrapper share one text: any match proves "3 / 3" shows.
        expect(
            screen.getAllByText((_, element) => element?.tagName === "DIV" && element.textContent === "3 / 3").length,
        ).toBeGreaterThan(0);
        expect(button("Halaman berikutnya").disabled).toBe(true);
        expect(button("Halaman terakhir").disabled).toBe(true);
        expect(button("Halaman sebelumnya").disabled).toBe(false);
    });

    it("changes the page and the page size through the table state", () => {
        listState = loaded(rows(25), { page: 1, take: 25, total: 63 });
        render(<WarehouseListPage />);
        fireEvent.click(button("Halaman berikutnya"));
        expect(tableState.setPage).toHaveBeenCalledWith(2);
        expect(combobox("Jumlah baris per halaman").textContent).toContain("25");
    });
});

describe("WarehouseListPage states", () => {
    it("shows a skeleton of six cards while the first page loads", () => {
        listState = { ...loaded([]), data: undefined, isLoading: true, isFetching: true };
        const { container } = render(<WarehouseListPage />);
        expect(skeletonCards(container)).toHaveLength(6);
        expect(screen.queryByText("Belum Ada Gudang")).toBeNull();
    });

    it("shows a skeleton, not an empty state, while a changed criterion loads after zero results", () => {
        listState = { ...loaded([], { total: 0 }), isPlaceholderData: true, isFetching: true };
        const { container } = render(<WarehouseListPage />);
        expect(skeletonCards(container)).toHaveLength(6);
        expect(screen.queryByText("Gudang Tidak Ditemukan")).toBeNull();
    });

    it("shows Belum Ada Gudang when ERP has no warehouse", () => {
        listState = loaded([], { total: 0 });
        render(<WarehouseListPage />);
        expect(screen.getByText("Belum Ada Gudang")).toBeTruthy();
    });

    it("shows Gudang Tidak Ditemukan and keeps the controls when no row matches (BR12)", () => {
        listState = loaded([], { total: 0 });
        tableState.hasCriteria = true;
        tableState.queryParams = { ...tableState.queryParams, search: "zzz" };
        render(<WarehouseListPage />);
        expect(screen.getByText("Gudang Tidak Ditemukan")).toBeTruthy();
        expect(screen.getByRole("textbox", { name: "Cari nama gudang" })).toBeTruthy();
        expect(screen.getByRole("group", { name: "Tipe Gudang" })).toBeTruthy();
        expect(combobox("Urutkan")).toBeTruthy();
        expect(button(/Atur Ulang/)).toBeTruthy();
    });

    it("treats a non-default sort as a criterion for the no-match text", () => {
        listState = loaded([], { total: 0 });
        tableState.queryParams = { ...tableState.queryParams, sortBy: "name", sortOrder: "asc" };
        render(<WarehouseListPage />);
        expect(screen.getByText("Gudang Tidak Ditemukan")).toBeTruthy();
    });

    it("shows the failure Alert with Coba Lagi that repeats the read (AC20)", () => {
        listState = { ...loaded([]), data: undefined, isError: true, error: new ApiClientError(503, "ERP tidak tersedia") };
        render(<WarehouseListPage />);
        expect(screen.getByText("Gudang Gagal Dimuat")).toBeTruthy();
        expect(screen.queryByText("ERP tidak tersedia")).toBeNull();
        fireEvent.click(button("Coba Lagi"));
        expect(listState.refetch).toHaveBeenCalledTimes(1);
    });

    it("shows a skeleton while an out-of-range page recovers (AC20)", () => {
        listState = { ...loaded([], { page: 3, total: 20 }), outOfRange: 1 };
        const { container } = render(<WarehouseListPage />);
        expect(skeletonCards(container)).toHaveLength(6);
        expect(screen.queryByText("Gudang Tidak Ditemukan")).toBeNull();
    });

    it("hands the recovery callback to the read only for an allowed user", () => {
        render(<WarehouseListPage />);
        expect(useWarehousesMock.mock.calls[0]).toEqual([
            tableState.queryParams,
            { enabled: true, onOutOfRange: tableState.recoverPage },
        ]);
    });
});

describe("WarehouseListPage access (AC5)", () => {
    it("shows a skeleton and sends no request while the user is not loaded", () => {
        access = "pending";
        const { container } = render(<WarehouseListPage />);
        expect(skeletonCards(container)).toHaveLength(6);
        expect(useWarehousesMock.mock.calls[0][1]).toMatchObject({ enabled: false });
    });

    it("shows Akses Ditolak and hides the data and every control for a user without the key", () => {
        access = "denied";
        render(<WarehouseListPage />);
        expect(screen.getByText("Akses Ditolak")).toBeTruthy();
        expect(screen.queryByText("Gudang Jakarta")).toBeNull();
        expect(screen.queryByRole("textbox")).toBeNull();
        expect(screen.queryByRole("button", { name: "Muat Ulang" })).toBeNull();
        expect(screen.queryByRole("button", { name: "Coba Lagi" })).toBeNull();
        expect(useWarehousesMock.mock.calls[0][1]).toMatchObject({ enabled: false });
    });

    it("shows Akses Ditolak when the API answers 403, with no retry", () => {
        listState = { ...loaded([]), data: undefined, isError: true, error: new ApiClientError(403, "Forbidden") };
        render(<WarehouseListPage />);
        expect(screen.getByText("Akses Ditolak")).toBeTruthy();
        expect(screen.queryByText("Forbidden")).toBeNull();
        expect(screen.queryByRole("button", { name: "Coba Lagi" })).toBeNull();
    });

    it("shows the same Akses Ditolak view for a 401", () => {
        listState = { ...loaded([]), data: undefined, isError: true, error: new ApiClientError(401, "Unauthorized") };
        render(<WarehouseListPage />);
        expect(screen.getByText("Akses Ditolak")).toBeTruthy();
    });
});
