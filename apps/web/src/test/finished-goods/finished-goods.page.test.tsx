/** @vitest-environment jsdom */
import type { ReactNode } from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type {
    QueryFinishedGoodsListDTO,
    ResponseFinishedGoodsDTO,
    ResponseFinishedGoodsFilterOptionsDTO,
    ResponseFinishedGoodsListDTO,
} from "@ticketing/shared/finished-goods/finished-goods.schema";
import { ApiClientError } from "@/lib/api";

// FQ03: a component test mocks the feature hook module, the boundary below the component.
const tableState = {
    searchInput: "",
    setSearch: vi.fn(),
    queryParams: { page: 1, take: 25 } as QueryFinishedGoodsListDTO,
    hasCriteria: false,
    setCategory: vi.fn(),
    setSize: vi.fn(),
    setStatus: vi.fn(),
    setGender: vi.fn(),
    setPage: vi.fn(),
    setPageSize: vi.fn(),
    recoverPage: vi.fn(),
    resetAll: vi.fn(),
};
type ListState = {
    data: ResponseFinishedGoodsListDTO | undefined;
    error: unknown;
    isError: boolean;
    isLoading: boolean;
    isFetching: boolean;
    isPlaceholderData: boolean;
    outOfRange: number | null;
    refetch: () => Promise<unknown>;
};
type OptionsState = {
    data: ResponseFinishedGoodsFilterOptionsDTO | undefined;
    error: unknown;
    isError: boolean;
    isLoading: boolean;
    isFetching: boolean;
    refetch: () => Promise<unknown>;
};
let listState: ListState;
let optionsState: OptionsState;
let access: "pending" | "allowed" | "denied";
// The router loader starts the request before the component query does.
let routerLoading = false;
const useCatalogMock = vi.fn();
const isAuth = (state: { isError: boolean; error: unknown }) =>
    state.isError && state.error instanceof ApiClientError && [401, 403].includes(state.error.status);

// The shared denial state and the real-observer behavior are covered in use.finished-goods.test.tsx.
vi.mock("@/features/finished-goods/use.finished-goods", () => ({
    useFinishedGoodsTableState: () => tableState,
    useFinishedGoodsCatalog: (...args: unknown[]) => {
        useCatalogMock(...args);
        return { list: listState, options: optionsState, denied: isAuth(listState) || isAuth(optionsState) };
    },
    useFinishedGoodsAccess: () => access,
}));
vi.mock("@tanstack/react-router", async (importOriginal) => {
    const actual = await importOriginal<typeof import("@tanstack/react-router")>();
    return {
        ...actual,
        Link: ({ children }: { children: ReactNode }) => <a href="/">{children}</a>,
        useRouterState: ({ select }: { select: (state: { isLoading: boolean }) => unknown }) =>
            select({ isLoading: routerLoading }),
    };
});

import { FinishedGoodsPage } from "@/features/finished-goods/components";

const row = (overrides: Partial<ResponseFinishedGoodsDTO> = {}): ResponseFinishedGoodsDTO => ({
    slug: "fg-001",
    code: "FG-001",
    name: "Product Alpha",
    size: 100,
    unit: "ML",
    gender: "UNISEX",
    is_others: false,
    status: "DISCONTINUE",
    category: "Parfum",
    ...overrides,
});

const rows = (n: number) => Array.from({ length: n }, (_, i) => row({ slug: `fg-${i}`, code: `FG-${i}` }));

const loaded = (
    items: ResponseFinishedGoodsDTO[],
    meta: { page?: number; take?: number; total?: number } = {},
): ListState => {
    const page = meta.page ?? 1;
    const take = meta.take ?? 25;
    return {
        data: { items, total: meta.total ?? items.length, page, take, query: { page, take } },
        error: null,
        isError: false,
        isLoading: false,
        isFetching: false,
        isPlaceholderData: false,
        outOfRange: null,
        refetch: vi.fn().mockResolvedValue(undefined),
    };
};

const OPTIONS: ResponseFinishedGoodsFilterOptionsDTO = {
    categories: [
        { slug: "edp", name: "Eau de Parfum" },
        { slug: "edt", name: "Eau de Toilette" },
    ],
    sizes: [30, 100, 1000],
};

const optionsLoaded = (): OptionsState => ({
    data: OPTIONS,
    error: null,
    isError: false,
    isLoading: false,
    isFetching: false,
    refetch: vi.fn().mockResolvedValue(undefined),
});

const button = (name: string | RegExp) => screen.getByRole("button", { name }) as HTMLButtonElement;
const combobox = (name: string) => screen.getByRole("combobox", { name }) as HTMLButtonElement;
const openFilter = (name: string) => fireEvent.click(combobox(name));

beforeAll(() => {
    // jsdom has no ResizeObserver or scrollIntoView; the table virtualizer and cmdk need them.
    globalThis.ResizeObserver ??= class {
        observe() {}
        unobserve() {}
        disconnect() {}
    };
    Element.prototype.scrollIntoView ??= () => {};
});

beforeEach(() => {
    routerLoading = false;
    access = "allowed";
    tableState.searchInput = "";
    tableState.queryParams = { page: 1, take: 25 };
    tableState.hasCriteria = false;
    listState = loaded([row()]);
    optionsState = optionsLoaded();
});

afterEach(() => {
    for (const fn of [
        tableState.setSearch,
        tableState.setCategory,
        tableState.setSize,
        tableState.setStatus,
        tableState.setGender,
        tableState.setPage,
        tableState.setPageSize,
        tableState.recoverPage,
        tableState.resetAll,
        useCatalogMock,
    ]) {
        fn.mockClear();
    }
});

describe("FinishedGoodsPage layout", () => {
    it("shows one title, the search, the four filters, and the table in the documented column order", () => {
        render(<FinishedGoodsPage />);
        expect(screen.getAllByRole("heading", { level: 1 }).map((heading) => heading.textContent)).toEqual([
            "Daftar Produk",
        ]);
        expect(screen.getByRole("textbox", { name: "Cari kode atau nama produk" })).toBeTruthy();
        for (const name of ["Kategori Produk", "Ukuran", "Status Produk", "Gender"]) {
            expect(combobox(name)).toBeTruthy();
        }
        expect(screen.getAllByRole("columnheader").map((header) => header.textContent?.trim())).toEqual([
            "KODE",
            "NAMA",
            "UKURAN",
            "UOM",
            "GENDER",
            "OTHERS",
            "STATUS",
            "KATEGORI",
        ]);
    });

    it("keeps one list: no status tabs", () => {
        render(<FinishedGoodsPage />);
        expect(screen.queryByRole("tablist")).toBeNull();
        expect(screen.queryByRole("tab")).toBeNull();
    });

    it("shows a discontinued product with its ERP status label in the default view", () => {
        render(<FinishedGoodsPage />);
        const cells = within(screen.getAllByRole("row")[1]).getAllByRole("cell");
        expect(cells.map((cell) => cell.textContent)).toEqual([
            "FG-001",
            "Product Alpha",
            "100",
            "ML",
            "UNISEX",
            "Tidak",
            "Discontinue",
            "Parfum",
        ]);
    });

    it("shows a dash for a missing size, unit, and category", () => {
        listState = loaded([row({ size: null, unit: null, category: null, is_others: true })]);
        render(<FinishedGoodsPage />);
        const cells = within(screen.getAllByRole("row")[1]).getAllByRole("cell");
        expect(cells.map((cell) => cell.textContent)).toEqual([
            "FG-001",
            "Product Alpha",
            "—",
            "—",
            "UNISEX",
            "Ya",
            "Discontinue",
            "—",
        ]);
    });

    it("shows no cursor controls", () => {
        render(<FinishedGoodsPage />);
        for (const name of ["Berikutnya", "Sebelumnya", "Halaman Pertama", "Hapus Kata Kunci"]) {
            expect(screen.queryByRole("button", { name })).toBeNull();
        }
    });
});

describe("FinishedGoodsPage loading", () => {
    it("shows a skeleton while the first page loads, never an empty state", () => {
        listState = { ...loaded([]), data: undefined, isLoading: true };
        const { container } = render(<FinishedGoodsPage />);
        expect(container.querySelector("[data-slot='skeleton']")).not.toBeNull();
        expect(screen.queryByText("Belum Ada Produk")).toBeNull();
        expect(screen.queryByText("Produk Tidak Ditemukan")).toBeNull();
        expect(screen.queryByText("KODE")).toBeNull();
    });

    it("marks the table region busy while a page loads and keeps the footer on the shown page", () => {
        tableState.queryParams = { page: 2, take: 25 };
        listState = { ...loaded(rows(25), { page: 1, total: 63 }), isFetching: true, isPlaceholderData: true };
        const { container } = render(<FinishedGoodsPage />);
        expect(container.querySelector("[aria-busy='true']")).not.toBeNull();
        expect(screen.getByText("1-25")).toBeTruthy();
    });

    it("marks the table region busy while the router loads and the query is idle", () => {
        routerLoading = true;
        const { container } = render(<FinishedGoodsPage />);
        expect(container.querySelector("[aria-busy='true']")).not.toBeNull();
    });

    it("shows a skeleton, not an empty state, while it recovers an out-of-range page", () => {
        tableState.queryParams = { page: 3, take: 25 };
        listState = { ...loaded([], { page: 3, total: 20 }), outOfRange: 1 };
        const { container } = render(<FinishedGoodsPage />);
        expect(container.querySelector("[data-slot='skeleton']")).not.toBeNull();
        expect(screen.queryByText("Produk Tidak Ditemukan")).toBeNull();
        expect(screen.queryByText("Belum Ada Produk")).toBeNull();
        expect(useCatalogMock.mock.calls.at(-1)?.[1]).toMatchObject({ onOutOfRange: tableState.recoverPage });
    });
});

describe("FinishedGoodsPage footer", () => {
    it("shows the range, the matching total, and page 1 of N (AC14)", () => {
        listState = loaded(rows(25), { total: 63 });
        render(<FinishedGoodsPage />);
        expect(screen.getByText("1-25")).toBeTruthy();
        expect(screen.getByText("63")).toBeTruthy();
        expect(screen.getByText("/").parentElement?.textContent?.replace(/\s+/g, " ").trim()).toBe("1 / 3");
    });

    it("names the four page buttons and the page size", () => {
        listState = loaded(rows(25), { total: 63 });
        render(<FinishedGoodsPage />);
        for (const name of ["Halaman pertama", "Halaman sebelumnya", "Halaman berikutnya", "Halaman terakhir"]) {
            expect(button(name)).toBeTruthy();
        }
        expect(combobox("Jumlah baris per halaman")).toBeTruthy();
    });

    it("disables first and previous on page 1, and sends the next and last page (AC14)", () => {
        listState = loaded(rows(25), { total: 63 });
        render(<FinishedGoodsPage />);
        expect(button("Halaman pertama").disabled).toBe(true);
        expect(button("Halaman sebelumnya").disabled).toBe(true);
        fireEvent.click(button("Halaman berikutnya"));
        fireEvent.click(button("Halaman terakhir"));
        expect(tableState.setPage.mock.calls).toEqual([[2], [3]]);
    });

    it("shows 51–63 of 63 on the last page and disables next and last (AC14)", () => {
        tableState.queryParams = { page: 3, take: 25 };
        listState = loaded(rows(13), { page: 3, total: 63 });
        render(<FinishedGoodsPage />);
        expect(screen.getByText("51-63")).toBeTruthy();
        expect(button("Halaman berikutnya").disabled).toBe(true);
        expect(button("Halaman terakhir").disabled).toBe(true);
        fireEvent.click(button("Halaman sebelumnya"));
        fireEvent.click(button("Halaman pertama"));
        expect(tableState.setPage.mock.calls).toEqual([[2], [1]]);
    });

    it("offers 10, 25, 50, 100, 250, and 500 rows and sends the chosen size (AC16)", () => {
        listState = loaded(rows(25), { total: 63 });
        render(<FinishedGoodsPage />);
        const trigger = combobox("Jumlah baris per halaman");
        fireEvent.keyDown(trigger, { key: "Enter" });
        const listbox = screen.getByRole("listbox");
        expect(within(listbox).getAllByRole("option").map((option) => option.textContent)).toEqual([
            "10",
            "25",
            "50",
            "100",
            "250",
            "500",
        ]);
        fireEvent.keyDown(within(listbox).getByRole("option", { name: "100" }), { key: "Enter" });
        expect(tableState.setPageSize.mock.calls).toEqual([[100]]);
    });
});

describe("FinishedGoodsPage search and reset", () => {
    it("sends typed text to the table state", () => {
        render(<FinishedGoodsPage />);
        fireEvent.change(screen.getByRole("textbox", { name: "Cari kode atau nama produk" }), {
            target: { value: "FG-001" },
        });
        expect(tableState.setSearch.mock.calls).toEqual([["FG-001"]]);
    });

    it("hides Atur Ulang without a criterion", () => {
        render(<FinishedGoodsPage />);
        expect(screen.queryByRole("button", { name: "Atur Ulang" })).toBeNull();
    });

    it("shows Atur Ulang with a criterion and clears everything on click (AC16)", () => {
        tableState.hasCriteria = true;
        tableState.queryParams = { page: 3, take: 50, status: "ACTIVE" };
        render(<FinishedGoodsPage />);
        fireEvent.click(button("Atur Ulang"));
        expect(tableState.resetAll).toHaveBeenCalledTimes(1);
    });
});

describe("FinishedGoodsPage filters", () => {
    it("filters by category from the returned options and sends the slug", () => {
        render(<FinishedGoodsPage />);
        openFilter("Kategori Produk");
        fireEvent.click(screen.getByRole("option", { name: "Eau de Toilette" }));
        expect(tableState.setCategory.mock.calls).toEqual([["edt"]]);
    });

    it("searches the category only within the returned options", () => {
        render(<FinishedGoodsPage />);
        openFilter("Kategori Produk");
        fireEvent.change(screen.getByPlaceholderText("Cari..."), { target: { value: "toilette" } });
        expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual(["Eau de Toilette"]);
        expect(tableState.setSearch).not.toHaveBeenCalled();
    });

    it("filters by size, searches inside the sizes, and sends a number", () => {
        render(<FinishedGoodsPage />);
        openFilter("Ukuran");
        expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual(["30", "100", "1.000"]);
        fireEvent.change(screen.getByPlaceholderText("Cari..."), { target: { value: "10" } });
        expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual(["100"]);
        fireEvent.click(screen.getByRole("option", { name: "100" }));
        expect(tableState.setSize.mock.calls).toEqual([[100]]);
    });

    it("offers all five statuses including Discontinue and sends the ERP value (AC17)", () => {
        render(<FinishedGoodsPage />);
        openFilter("Status Produk");
        expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual([
            "Pending",
            "Aktif",
            "Favorit",
            "Discontinue",
            "New Launching",
        ]);
        fireEvent.click(screen.getByRole("option", { name: "Discontinue" }));
        expect(tableState.setStatus.mock.calls).toEqual([["DISCONTINUE"]]);
    });

    it("filters by gender and sends the ERP value", () => {
        render(<FinishedGoodsPage />);
        openFilter("Gender");
        expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual(["Women", "Men", "Unisex"]);
        fireEvent.click(screen.getByRole("option", { name: "Women" }));
        expect(tableState.setGender.mock.calls).toEqual([["WOMEN"]]);
    });

    it("shows every selected value from the URL and clears one filter on its own", () => {
        tableState.hasCriteria = true;
        tableState.queryParams = {
            page: 1,
            take: 25,
            category_slug: "edp",
            size: 100,
            status: "DISCONTINUE",
            gender: "WOMEN",
        };
        render(<FinishedGoodsPage />);
        expect(combobox("Kategori Produk").textContent).toBe("Eau de Parfum");
        expect(combobox("Ukuran").textContent).toBe("100");
        expect(combobox("Status Produk").textContent).toBe("Discontinue");
        expect(combobox("Gender").textContent).toBe("Women");

        openFilter("Status Produk");
        fireEvent.click(screen.getByText("Hapus Filter..."));
        expect(tableState.setStatus.mock.calls).toEqual([[undefined]]);
        expect(tableState.setGender).not.toHaveBeenCalled();
    });

    it("keeps the selected category and size when they are outside the option page", () => {
        tableState.hasCriteria = true;
        tableState.queryParams = { page: 1, take: 25, category_slug: "old-line", size: 75 };
        render(<FinishedGoodsPage />);
        expect(combobox("Kategori Produk").textContent).toBe("old-line");
        expect(combobox("Ukuran").textContent).toBe("75");
    });

    it("keeps the selected values while the options load, and disables only category and size", () => {
        tableState.queryParams = { page: 1, take: 25, category_slug: "edp", size: 100, status: "ACTIVE" };
        optionsState = { ...optionsLoaded(), data: undefined, isLoading: true };
        render(<FinishedGoodsPage />);
        expect(combobox("Kategori Produk").disabled).toBe(true);
        expect(combobox("Ukuran").disabled).toBe(true);
        expect(combobox("Status Produk").disabled).toBe(false);
        expect(combobox("Gender").disabled).toBe(false);
        expect(combobox("Status Produk").textContent).toBe("Aktif");
    });
});

describe("FinishedGoodsPage filter option failure", () => {
    beforeEach(() => {
        tableState.queryParams = { page: 1, take: 25, category_slug: "edp", status: "ACTIVE" };
        optionsState = { ...optionsLoaded(), data: undefined, isError: true, error: new ApiClientError(502, "x") };
    });

    it("keeps the product list, the applied filters, and the selected fallback label", () => {
        render(<FinishedGoodsPage />);
        expect(screen.getByText("FG-001")).toBeTruthy();
        expect(combobox("Kategori Produk").textContent).toBe("edp");
        expect(combobox("Status Produk").textContent).toBe("Aktif");
        expect(screen.getByText(/Opsi kategori dan ukuran belum dapat dimuat/)).toBeTruthy();
    });

    it("retries only the options and never the list", () => {
        render(<FinishedGoodsPage />);
        fireEvent.click(button("Coba Lagi memuat opsi filter"));
        expect(optionsState.refetch).toHaveBeenCalledTimes(1);
        expect(listState.refetch).not.toHaveBeenCalled();
    });

    it("keeps the server message out of the screen", () => {
        optionsState = {
            ...optionsState,
            error: new ApiClientError(502, "upstream https://erp.internal:5432 stack trace"),
        };
        render(<FinishedGoodsPage />);
        expect(screen.queryByText(/erp\.internal/)).toBeNull();
    });

    it("shows no option message when the options loaded", () => {
        optionsState = optionsLoaded();
        render(<FinishedGoodsPage />);
        expect(screen.queryByText(/Opsi kategori dan ukuran/)).toBeNull();
    });
});

describe("FinishedGoodsPage empty states", () => {
    it("shows Belum Ada Produk for an empty catalog with no criterion, and no footer", () => {
        listState = loaded([], { total: 0 });
        render(<FinishedGoodsPage />);
        expect(screen.getByText("Belum Ada Produk")).toBeTruthy();
        expect(screen.queryByText("Produk Tidak Ditemukan")).toBeNull();
        expect(screen.queryByRole("button", { name: "Halaman berikutnya" })).toBeNull();
    });

    it("shows Produk Tidak Ditemukan for zero matches and keeps search and filters visible", () => {
        tableState.hasCriteria = true;
        tableState.queryParams = { page: 1, take: 25, status: "PENDING" };
        listState = loaded([], { total: 0 });
        render(<FinishedGoodsPage />);
        expect(screen.getByText("Produk Tidak Ditemukan")).toBeTruthy();
        expect(screen.queryByText("Belum Ada Produk")).toBeNull();
        expect(screen.getByRole("textbox", { name: "Cari kode atau nama produk" })).toBeTruthy();
        expect(combobox("Status Produk")).toBeTruthy();
        fireEvent.click(button("Atur Ulang"));
        expect(tableState.resetAll).toHaveBeenCalledTimes(1);
    });

    it("shows a skeleton, not a stale empty message, while new criteria load over zero results", () => {
        // The URL criteria were just cleared; the zero-result data still belongs to the old criteria.
        tableState.queryParams = { page: 1, take: 25 };
        listState = { ...loaded([], { total: 0 }), isFetching: true, isPlaceholderData: true };
        const { container } = render(<FinishedGoodsPage />);
        expect(container.querySelector("[data-slot='skeleton']")).not.toBeNull();
        expect(screen.queryByText("Belum Ada Produk")).toBeNull();
        expect(screen.queryByText("Produk Tidak Ditemukan")).toBeNull();
    });

    it("treats a typed search as a criterion for the empty message", () => {
        tableState.queryParams = { page: 1, take: 25, search: "zzz" };
        tableState.hasCriteria = true;
        listState = loaded([], { total: 0 });
        render(<FinishedGoodsPage />);
        expect(screen.getByText("Produk Tidak Ditemukan")).toBeTruthy();
    });
});

describe("FinishedGoodsPage failures", () => {
    it("shows a failure alert with Coba Lagi that retries the list only, and no rows", () => {
        listState = { ...loaded([]), data: undefined, isError: true, error: new ApiClientError(503, "x") };
        render(<FinishedGoodsPage />);
        expect(within(screen.getByRole("alert")).getByText("Produk Gagal Dimuat")).toBeTruthy();
        fireEvent.click(button("Coba Lagi"));
        expect(listState.refetch).toHaveBeenCalledTimes(1);
        expect(optionsState.refetch).not.toHaveBeenCalled();
        expect(screen.queryByText("KODE")).toBeNull();
        expect(screen.getByRole("textbox", { name: "Cari kode atau nama produk" })).toBeTruthy();
    });

    it("keeps the server message out of the alert", () => {
        listState = {
            ...loaded([]),
            data: undefined,
            isError: true,
            error: new ApiClientError(502, "upstream https://erp.internal:5432 stack trace"),
        };
        render(<FinishedGoodsPage />);
        expect(screen.queryByText(/erp\.internal/)).toBeNull();
    });

    it("treats a 422 as a plain failure with Coba Lagi, not a cursor problem", () => {
        listState = {
            ...loaded([]),
            data: undefined,
            isError: true,
            error: new ApiClientError(422, "Validasi gagal", {
                code: "VALIDATION_ERROR",
                details: [{ path: "cursor", message: "Cursor tidak valid" }],
            }),
        };
        render(<FinishedGoodsPage />);
        expect(button("Coba Lagi")).toBeTruthy();
        expect(screen.queryByRole("button", { name: "Halaman Pertama" })).toBeNull();
    });

    it("disables Coba Lagi while the router loads", () => {
        routerLoading = true;
        listState = { ...loaded([]), data: undefined, isError: true, error: new ApiClientError(503, "x") };
        render(<FinishedGoodsPage />);
        expect(button("Coba Lagi").disabled).toBe(true);
    });

    it("shows no stale rows for another error that keeps previous data", () => {
        listState = { ...loaded([row()]), isError: true, error: new ApiClientError(503, "x") };
        render(<FinishedGoodsPage />);
        expect(screen.queryByText("FG-001")).toBeNull();
        expect(button("Coba Lagi")).toBeTruthy();
    });
});

describe("FinishedGoodsPage permission", () => {
    const expectDenied = () => {
        expect(screen.getByRole("heading", { name: "Akses Ditolak" })).toBeTruthy();
        expect(screen.queryByText("FG-001")).toBeNull();
        expect(screen.queryByText("KODE")).toBeNull();
        expect(screen.queryByRole("textbox")).toBeNull();
        expect(screen.queryByRole("combobox")).toBeNull();
        expect(screen.queryByRole("button", { name: /Coba Lagi/ })).toBeNull();
        expect(screen.queryByRole("button", { name: "Halaman berikutnya" })).toBeNull();
    };

    // The catalog hook turns both reads off when `allowed` is false (use.finished-goods.test.tsx).
    it("shows Akses Ditolak without the read key and tells the catalog it is not allowed", () => {
        access = "denied";
        render(<FinishedGoodsPage />);
        expectDenied();
        expect(useCatalogMock.mock.calls.at(-1)?.[1]).toMatchObject({ allowed: false });
    });

    it("waits with a skeleton and no request until the user loads", () => {
        access = "pending";
        const { container } = render(<FinishedGoodsPage />);
        expect(container.querySelector("[data-slot='skeleton']")).not.toBeNull();
        expect(screen.queryByRole("heading", { name: "Akses Ditolak" })).toBeNull();
        expect(screen.queryByRole("combobox")).toBeNull();
        expect(useCatalogMock.mock.calls.at(-1)?.[1]).toMatchObject({ allowed: false });
    });

    it("allows both reads when the user may read", () => {
        render(<FinishedGoodsPage />);
        expect(useCatalogMock.mock.calls.at(-1)?.[1]).toMatchObject({ allowed: true });
    });

    it("shows Akses Ditolak on a 403 refresh and hides prior rows, search, filters, and retry", () => {
        listState = { ...loaded([row()]), isError: true, error: new ApiClientError(403, "Forbidden") };
        render(<FinishedGoodsPage />);
        expectDenied();
    });

    it.each([401, 403])("shows Akses Ditolak when the options answer %i", (status) => {
        optionsState = { ...optionsLoaded(), data: undefined, isError: true, error: new ApiClientError(status, "x") };
        render(<FinishedGoodsPage />);
        expectDenied();
    });
});
