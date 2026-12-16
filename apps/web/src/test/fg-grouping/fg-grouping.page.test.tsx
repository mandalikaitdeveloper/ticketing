/** @vitest-environment jsdom */
import { fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type {
    QueryFgGroupingDTO,
    ResponseFgGroupingItemDTO,
    ResponseFgGroupingListDTO,
    ResponseFgGroupingMemberDTO,
} from "@ticketing/shared/fg-grouping/fg-grouping.schema";
import { ApiClientError } from "@/lib/api";

// FQ03: a component test mocks the feature hook module, the boundary below the component.
const tableState = {
    searchInput: "",
    setSearch: vi.fn(),
    queryParams: { page: 1, take: 25 } as QueryFgGroupingDTO,
    hasCriteria: false,
    setPage: vi.fn(),
    setPageSize: vi.fn(),
    recoverPage: vi.fn(),
    resetAll: vi.fn(),
};
type ListState = {
    data: ResponseFgGroupingListDTO | undefined;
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
const useFgGroupsMock = vi.fn();

vi.mock("@/features/fg-grouping/use.fg-grouping", () => ({
    useFgGroupingTableState: () => tableState,
    useFgGroupingAccess: () => access,
    useFgGroups: (...args: unknown[]) => {
        useFgGroupsMock(...args);
        return listState;
    },
}));
vi.mock("@tanstack/react-router", async (importOriginal) => {
    const actual = await importOriginal<typeof import("@tanstack/react-router")>();
    return {
        ...actual,
        Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
        useRouterState: ({ select }: { select: (state: { isLoading: boolean }) => unknown }) =>
            select({ isLoading: routerLoading }),
    };
});

import { FgGroupingPage } from "@/features/fg-grouping/components";

const member = (overrides: Partial<ResponseFgGroupingMemberDTO> = {}): ResponseFgGroupingMemberDTO => ({
    slug: "fg-009",
    code: "FG-009",
    name: "Alpha 100ml",
    role: "MAIN_BOTTLE",
    status: "ACTIVE",
    ...overrides,
});

const group = (overrides: Partial<ResponseFgGroupingItemDTO> = {}): ResponseFgGroupingItemDTO => {
    const members = overrides.members ?? [member()];
    return {
        kind: "GROUP",
        id: "5b0f6a5e-37c1-4a53-9d63-7c6f5f1b6f10",
        name: "Alpha",
        member_count: members.length,
        members,
        ...overrides,
    };
};

const ungrouped = (overrides: Partial<ResponseFgGroupingItemDTO> = {}): ResponseFgGroupingItemDTO =>
    group({ kind: "UNGROUPED", id: null, name: null, ...overrides });

const loaded = (
    items: ResponseFgGroupingItemDTO[],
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

const button = (name: string | RegExp) => screen.getByRole("button", { name }) as HTMLButtonElement;
const combobox = (name: string) => screen.getByRole("combobox", { name }) as HTMLButtonElement;
const SEARCH_LABEL = "Cari grup, kode, atau nama produk";
// The skeleton is aria-hidden and holds no table rows with data.
const skeleton = (container: HTMLElement) => container.querySelectorAll("[data-slot=skeleton]");

beforeAll(() => {
    // jsdom has no ResizeObserver or scrollIntoView; Radix Select needs them.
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
    listState = loaded([group()]);
    tableState.searchInput = "";
    tableState.queryParams = { page: 1, take: 25 };
    tableState.hasCriteria = false;
});

afterEach(() => {
    vi.clearAllMocks();
});

describe("FgGroupingPage grouped table", () => {
    it("shows the title FG Grouping as the only h1", () => {
        render(<FgGroupingPage />);
        expect(screen.getAllByRole("heading", { level: 1 }).map((heading) => heading.textContent)).toEqual([
            "FG Grouping",
        ]);
    });

    it("shows the columns Kode, Nama Produk, Role, and Status (DS-F02)", () => {
        render(<FgGroupingPage />);
        const headers = screen.getAllByRole("columnheader").map((cell) => cell.textContent?.trim());
        expect(headers).toEqual(["Kode", "Nama Produk", "Role", "Status"]);
    });

    it("shows group Alpha with its name, 3 FG, and its 3 members (AC1)", () => {
        listState = loaded([
            group({
                members: [
                    member({ slug: "fg-009", code: "FG-009", name: "Alpha 100ml", role: "MAIN_BOTTLE" }),
                    member({ slug: "fg-002", code: "FG-002", name: "Alpha 10ml", role: "VIAL" }),
                    member({ slug: "fg-003", code: "FG-003", name: "Alpha atomizer", role: "ATOMIZER" }),
                ],
            }),
        ]);
        render(<FgGroupingPage />);
        const header = button(/Alpha/);
        expect(header.textContent).toContain("3 FG");
        for (const code of ["FG-009", "FG-002", "FG-003"]) expect(screen.getByText(code)).toBeTruthy();
        expect(screen.getByText("Alpha 100ml")).toBeTruthy();
    });

    it("keeps the member order of the response (AC13)", () => {
        listState = loaded([
            group({
                members: [
                    member({ slug: "a", code: "FG-009", role: "MAIN_BOTTLE" }),
                    member({ slug: "b", code: "FG-002", role: "VIAL" }),
                    member({ slug: "c", code: "FG-003", role: "ATOMIZER" }),
                    member({ slug: "d", code: "FG-001", role: null }),
                ],
            }),
        ]);
        render(<FgGroupingPage />);
        const codes = screen.getAllByText(/^FG-\d{3}$/).map((node) => node.textContent);
        expect(codes).toEqual(["FG-009", "FG-002", "FG-003", "FG-001"]);
    });

    it("shows the ERP role terms and a dash for no role (AC13)", () => {
        listState = loaded([
            group({
                members: [
                    member({ slug: "a", code: "FG-009", role: "MAIN_BOTTLE" }),
                    member({ slug: "b", code: "FG-002", role: "VIAL" }),
                    member({ slug: "c", code: "FG-003", role: "ATOMIZER" }),
                    member({ slug: "d", code: "FG-004", role: "SINGLE" }),
                    member({ slug: "e", code: "FG-001", role: null }),
                ],
            }),
        ]);
        render(<FgGroupingPage />);
        for (const label of ["Main Bottle", "Vial", "Atomizer", "Single"]) expect(screen.getByText(label)).toBeTruthy();
        expect(screen.getByText("-")).toBeTruthy();
    });

    it("shows the status label of each member, including a discontinued FG (AC8)", () => {
        listState = loaded([
            group({
                name: "Beta",
                members: [
                    member({ slug: "a", code: "FG-010", status: "ACTIVE" }),
                    member({ slug: "b", code: "FG-011", status: "DISCONTINUE" }),
                ],
            }),
        ]);
        render(<FgGroupingPage />);
        expect(button(/Beta/).textContent).toContain("2 FG");
        expect(screen.getByText("Aktif")).toBeTruthy();
        expect(screen.getByText("Discontinue")).toBeTruthy();
    });

    it("shows a group without members as 0 FG with no member row (AC9)", () => {
        listState = loaded([group({ name: "Empty", members: [] })]);
        render(<FgGroupingPage />);
        expect(button(/Empty/).textContent).toContain("0 FG");
        expect(screen.queryByText(/^FG-\d+$/)).toBeNull();
        expect(screen.queryByText(/Menampilkan \d+ dari/)).toBeNull();
    });

    it("pins the Kode column through the DataTable and the group label through its full-width row (DS-W)", () => {
        render(<FgGroupingPage />);
        const pinned = (element: Element) => {
            const classes = element.className.split(/\s+/);
            return classes.includes("sticky") && classes.includes("left-0");
        };
        const head = screen.getByRole("columnheader", { name: /Kode/ });
        expect(pinned(head)).toBe(true);
        expect(head.className).toContain("bg-muted");
        const codeCell = screen.getByText("FG-009").closest("td") as HTMLElement;
        expect(pinned(codeCell)).toBe(true);
        expect(codeCell.className).toContain("bg-card");
        // The full-width header row wraps its label in a left-sticky box.
        const label = button(/Alpha/);
        expect(pinned(label.parentElement as HTMLElement)).toBe(true);
        expect(label.className).toContain("bg-muted");
        // The other columns scroll.
        expect(pinned(screen.getByText("Alpha 100ml").closest("td") as HTMLElement)).toBe(false);
    });

    it("pins the truncation note to the left edge too", () => {
        listState = loaded([group({ member_count: 9, members: [member()] })]);
        render(<FgGroupingPage />);
        const box = screen.getByText(/Gunakan pencarian untuk mempersempit/).parentElement as HTMLElement;
        expect(box.className).toContain("sticky");
        expect(box.className).toContain("left-0");
        expect(box.closest("td")?.getAttribute("colspan")).toBe("4");
    });

    describe("virtualization (FU01)", () => {
        beforeEach(() => {
            // jsdom has no layout; give the scroll container a 600px viewport.
            vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(600);
            vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(800);
        });

        afterEach(() => vi.restoreAllMocks());

        it("renders fewer DOM rows than 5,000 for a page of 5,000 member rows", async () => {
            const members = Array.from({ length: 5000 }, (_, index) =>
                member({ slug: `m-${index}`, code: `FG-${String(index).padStart(5, "0")}`, name: `Produk ${index}` }),
            );
            listState = loaded([ungrouped({ member_count: 5000, members })]);
            render(<FgGroupingPage />);
            await screen.findByText("FG-00000");
            const bodyRows = document.querySelectorAll("tbody tr:not([aria-hidden])");
            expect(bodyRows.length).toBeGreaterThan(1);
            expect(bodyRows.length).toBeLessThan(5000);
            expect(bodyRows.length).toBeLessThan(100);
            expect(screen.queryByText("FG-04999")).toBeNull();
            // The group header row is still the first row.
            expect(button(/Belum Dikelompokkan/).textContent).toContain("5.000 FG");
        });
    });

    it("shows the ungrouped section as Belum Dikelompokkan, last (AC10)", () => {
        listState = loaded([
            group(),
            ungrouped({ members: [member({ slug: "u1", code: "FG-900" }), member({ slug: "u2", code: "FG-901" })] }),
        ]);
        render(<FgGroupingPage />);
        const headers = screen
            .getAllByRole("button", { expanded: true })
            .map((node) => node.textContent ?? "");
        expect(headers).toHaveLength(2);
        expect(headers[0]).toContain("Alpha");
        expect(headers[1]).toContain("Belum Dikelompokkan");
        expect(headers[1]).toContain("2 FG");
    });

    it("spans the group header row over all four columns", () => {
        render(<FgGroupingPage />);
        const cell = button(/Alpha/).closest("td");
        expect(cell?.getAttribute("colspan")).toBe("4");
    });

    it("shows the truncation note when ERP sent fewer members than the section holds (AC18)", () => {
        const sent = Array.from({ length: 500 }, (_, index) =>
            member({ slug: `u-${index}`, code: `FG-${String(index).padStart(4, "0")}` }),
        );
        listState = loaded([ungrouped({ member_count: 612, members: sent })]);
        render(<FgGroupingPage />);
        expect(button(/Belum Dikelompokkan/).textContent).toContain("612 FG");
        expect(screen.getByText("Menampilkan 500 dari 612 FG. Gunakan pencarian untuk mempersempit.")).toBeTruthy();
    });

    it("shows the note with 0 sent for a section that sends no member (AC19)", () => {
        listState = loaded([group({ name: "Heavy", member_count: 40, members: [] })]);
        render(<FgGroupingPage />);
        expect(screen.getByText("Menampilkan 0 dari 40 FG. Gunakan pencarian untuk mempersempit.")).toBeTruthy();
    });

    it("shows no note when every member was sent", () => {
        render(<FgGroupingPage />);
        expect(screen.queryByText(/Gunakan pencarian untuk mempersempit/)).toBeNull();
    });

    it("shows no issuance figure and no percentage anywhere (BR5)", () => {
        render(<FgGroupingPage />);
        expect(screen.queryByText(/%/)).toBeNull();
        expect(screen.queryByText(/issuance|penerbitan|persen|forecast/i)).toBeNull();
    });
});

describe("FgGroupingPage toggle", () => {
    it("starts every section expanded", () => {
        listState = loaded([group(), group({ id: "7c0f6a5e-37c1-4a53-9d63-7c6f5f1b6f11", name: "Beta" })]);
        render(<FgGroupingPage />);
        expect(screen.getAllByRole("button", { expanded: true })).toHaveLength(2);
    });

    it("hides and shows only the members of the clicked section", () => {
        listState = loaded([
            group({ members: [member({ slug: "a", code: "FG-A1" })] }),
            group({
                id: "7c0f6a5e-37c1-4a53-9d63-7c6f5f1b6f11",
                name: "Beta",
                members: [member({ slug: "b", code: "FG-B1" })],
            }),
        ]);
        render(<FgGroupingPage />);
        fireEvent.click(button(/Alpha/));
        expect(button(/Alpha/).getAttribute("aria-expanded")).toBe("false");
        expect(screen.queryByText("FG-A1")).toBeNull();
        expect(screen.getByText("FG-B1")).toBeTruthy();
        // The header stays visible and the toggle keeps the count.
        expect(button(/Alpha/).textContent).toContain("1 FG");

        fireEvent.click(button(/Alpha/));
        expect(button(/Alpha/).getAttribute("aria-expanded")).toBe("true");
        expect(screen.getByText("FG-A1")).toBeTruthy();
    });

    it("never changes the URL state when a section toggles", () => {
        render(<FgGroupingPage />);
        fireEvent.click(button(/Alpha/));
        expect(tableState.setPage).not.toHaveBeenCalled();
        expect(tableState.setSearch).not.toHaveBeenCalled();
        expect(tableState.resetAll).not.toHaveBeenCalled();
    });
});

describe("FgGroupingPage filter row and toolbar", () => {
    it("sends the typed text to setSearch (AC14)", () => {
        render(<FgGroupingPage />);
        fireEvent.change(screen.getByRole("textbox", { name: SEARCH_LABEL }), { target: { value: "rose" } });
        expect(tableState.setSearch).toHaveBeenCalledWith("rose");
    });

    it("shows the typed text from the table state", () => {
        tableState.searchInput = "alpha";
        render(<FgGroupingPage />);
        expect((screen.getByRole("textbox", { name: SEARCH_LABEL }) as HTMLInputElement).value).toBe("alpha");
    });

    it("hides Atur Ulang while no search is active (DS-G01)", () => {
        render(<FgGroupingPage />);
        expect(screen.queryByRole("button", { name: /Atur Ulang/ })).toBeNull();
    });

    it("shows Atur Ulang while a search is active and resets on click (AC16)", () => {
        tableState.hasCriteria = true;
        render(<FgGroupingPage />);
        fireEvent.click(button(/Atur Ulang/));
        expect(tableState.resetAll).toHaveBeenCalledTimes(1);
    });

    it("shows the title Daftar Grup with the total in the list toolbar (AC16)", () => {
        listState = loaded([group()], { total: 41 });
        render(<FgGroupingPage />);
        const toolbar = within(screen.getByRole("group", { name: "Toolbar Daftar Grup" }));
        expect(toolbar.getByRole("heading", { level: 2, name: /Daftar Grup/ })).toBeTruthy();
        expect(toolbar.getByText("(41)").getAttribute("aria-live")).toBe("polite");
    });

    it("shows no total in the toolbar while nothing is loaded", () => {
        listState = { ...loaded([]), data: undefined, isLoading: true, isFetching: true };
        render(<FgGroupingPage />);
        expect(screen.queryByText(/^\(\d+\)$/)).toBeNull();
    });

    it("reloads the current page with Muat Ulang in the list toolbar (AC17)", () => {
        render(<FgGroupingPage />);
        const toolbar = within(screen.getByRole("group", { name: "Toolbar Daftar Grup" }));
        fireEvent.click(toolbar.getByRole("button", { name: "Muat Ulang" }));
        expect(listState.refetch).toHaveBeenCalledTimes(1);
    });

    it("disables Muat Ulang while a request runs", () => {
        listState = { ...loaded([group()]), isFetching: true };
        render(<FgGroupingPage />);
        expect(button("Muat Ulang").disabled).toBe(true);
    });
});

describe("FgGroupingPage pagination", () => {
    it("shows 26-41 of 41, page 2 of 2, and disables Berikutnya and Terakhir (AC16)", () => {
        listState = loaded([group(), ungrouped({ members: [] })], { page: 2, take: 25, total: 41 });
        tableState.queryParams = { page: 2, take: 25 };
        render(<FgGroupingPage />);
        expect(screen.getByText(/Menampilkan/, { selector: "p" }).textContent).toBe("Menampilkan 26-41 dari 41");
        expect(
            screen.getAllByText((_, element) => element?.tagName === "DIV" && element.textContent === "2 / 2").length,
        ).toBeGreaterThan(0);
        expect(button("Halaman berikutnya").disabled).toBe(true);
        expect(button("Halaman terakhir").disabled).toBe(true);
        expect(button("Halaman sebelumnya").disabled).toBe(false);
    });

    it("changes the page through the table state", () => {
        listState = loaded([group()], { page: 1, take: 25, total: 41 });
        render(<FgGroupingPage />);
        fireEvent.click(button("Halaman berikutnya"));
        expect(tableState.setPage).toHaveBeenCalledWith(2);
    });

    it("offers the page sizes 10, 25, 50, and 100 only", async () => {
        listState = loaded([group()], { page: 1, take: 25, total: 41 });
        render(<FgGroupingPage />);
        fireEvent.click(combobox("Jumlah baris per halaman"));
        const options = await screen.findAllByRole("option");
        expect(options.map((option) => option.textContent?.trim())).toEqual(["10", "25", "50", "100"]);
        fireEvent.click(screen.getByRole("option", { name: "50" }));
        expect(tableState.setPageSize).toHaveBeenCalledWith(50);
    });
});

describe("FgGroupingPage states", () => {
    it("shows a skeleton while the first page loads", () => {
        listState = { ...loaded([]), data: undefined, isLoading: true, isFetching: true };
        const { container } = render(<FgGroupingPage />);
        expect(skeleton(container).length).toBeGreaterThan(0);
        expect(screen.queryByText("Belum Ada Grup FG")).toBeNull();
    });

    it("shows a skeleton, not an empty state, while a changed search loads after zero results", () => {
        listState = { ...loaded([], { total: 0 }), isPlaceholderData: true, isFetching: true };
        const { container } = render(<FgGroupingPage />);
        expect(skeleton(container).length).toBeGreaterThan(0);
        expect(screen.queryByText("Grup FG Tidak Ditemukan")).toBeNull();
    });

    it("shows Belum Ada Grup FG when ERP has no group and no FG", () => {
        listState = loaded([], { total: 0 });
        render(<FgGroupingPage />);
        expect(screen.getByText("Belum Ada Grup FG")).toBeTruthy();
    });

    it("shows Grup FG Tidak Ditemukan and keeps the search and Atur Ulang when nothing matches (AC15)", () => {
        listState = loaded([], { total: 0 });
        tableState.hasCriteria = true;
        tableState.queryParams = { page: 1, take: 25, search: "zzz" };
        render(<FgGroupingPage />);
        expect(screen.getByText("Grup FG Tidak Ditemukan")).toBeTruthy();
        expect(screen.getByRole("textbox", { name: SEARCH_LABEL })).toBeTruthy();
        expect(button(/Atur Ulang/)).toBeTruthy();
    });

    it("shows the failure Alert with Coba Lagi that repeats the read (AC17)", () => {
        listState = { ...loaded([]), data: undefined, isError: true, error: new ApiClientError(503, "ERP tidak tersedia") };
        render(<FgGroupingPage />);
        expect(screen.getByText("Grup FG Gagal Dimuat")).toBeTruthy();
        expect(screen.queryByText("ERP tidak tersedia")).toBeNull();
        fireEvent.click(button("Coba Lagi"));
        expect(listState.refetch).toHaveBeenCalledTimes(1);
    });

    it("shows a skeleton while an out-of-range page recovers (AC20)", () => {
        listState = { ...loaded([], { page: 5, total: 30 }), outOfRange: 2 };
        const { container } = render(<FgGroupingPage />);
        expect(skeleton(container).length).toBeGreaterThan(0);
        expect(screen.queryByText("Grup FG Tidak Ditemukan")).toBeNull();
    });

    it("hands the recovery callback to the read only for an allowed user", () => {
        render(<FgGroupingPage />);
        expect(useFgGroupsMock.mock.calls[0]).toEqual([
            tableState.queryParams,
            { enabled: true, onOutOfRange: tableState.recoverPage },
        ]);
    });
});

describe("FgGroupingPage access (AC4)", () => {
    it("shows a skeleton and sends no request while the user is not loaded", () => {
        access = "pending";
        const { container } = render(<FgGroupingPage />);
        expect(skeleton(container).length).toBeGreaterThan(0);
        expect(useFgGroupsMock.mock.calls[0][1]).toMatchObject({ enabled: false });
    });

    it("shows Akses Ditolak and hides the data and every control for a user without the key", () => {
        access = "denied";
        render(<FgGroupingPage />);
        expect(screen.getByText("Akses Ditolak")).toBeTruthy();
        expect(screen.queryByText("Alpha")).toBeNull();
        expect(screen.queryByRole("textbox")).toBeNull();
        expect(screen.queryByRole("button", { name: "Muat Ulang" })).toBeNull();
        expect(screen.queryByRole("button", { name: "Coba Lagi" })).toBeNull();
        expect(useFgGroupsMock.mock.calls[0][1]).toMatchObject({ enabled: false });
    });

    it.each([401, 403])("shows Akses Ditolak when the API answers %i, with no rows and no retry", (status) => {
        listState = { ...loaded([]), data: undefined, isError: true, error: new ApiClientError(status, "denied") };
        render(<FgGroupingPage />);
        expect(screen.getByText("Akses Ditolak")).toBeTruthy();
        expect(screen.queryByText("denied")).toBeNull();
        expect(screen.queryByRole("textbox")).toBeNull();
        expect(screen.queryByRole("button", { name: "Coba Lagi" })).toBeNull();
    });
});
