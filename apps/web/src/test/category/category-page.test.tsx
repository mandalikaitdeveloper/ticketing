/** @vitest-environment jsdom */
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { Provider, createStore } from "jotai";
import type { ResponseCategoryItemDTO } from "@ticketing/shared/category/category.schema";
import { currentUserAtom } from "@/features/auth/auth.store";
import { ApiClientError } from "@/lib/api";
import { stubTableContainerWidth } from "@/test/components/table/table-container.fixture";
import { makeSession } from "@/test/auth/session.fixture";

// FQ03: a page test mocks the feature hook module, the boundary below the component.
const mocks = vi.hoisted(() => ({
    useCategories: vi.fn(),
    setStatus: vi.fn(),
    status: { current: "all" as string },
    create: vi.fn(),
    update: vi.fn(),
    notifyUnchanged: vi.fn(),
    deactivate: vi.fn(),
    activate: vi.fn(),
}));
vi.mock("@/features/category/use.category", () => ({
    useCategories: mocks.useCategories,
    useCategoryTableState: () => ({ status: mocks.status.current, setStatus: mocks.setStatus }),
    useFormCategory: () => ({
        create: { mutateAsync: mocks.create, isPending: false },
        update: { mutateAsync: mocks.update, isPending: false },
        notifyUnchanged: mocks.notifyUnchanged,
    }),
    useActionCategory: () => ({
        deactivate: { mutateAsync: mocks.deactivate, isPending: false, variables: undefined },
        activate: { mutateAsync: mocks.activate, isPending: false, variables: undefined },
    }),
}));

// jsdom has no ResizeObserver (dialog primitives) and no scrollIntoView (cmdk).
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
Element.prototype.scrollIntoView ??= () => {};

import { CategoryPage } from "@/features/category/components";

const MANAGE = "ticketing:category:manage";
const ITEMS: ResponseCategoryItemDTO[] = [
    { id: "a1", name: "Jaringan", sort_order: 1, is_active: true },
    { id: "b2", name: "Printer", sort_order: 2, is_active: false },
    { id: "c3", name: "Akun", sort_order: 3, is_active: true },
];

const listOf = (items: ResponseCategoryItemDTO[] = ITEMS, limit = 100) => ({
    data: { items, limit }, isLoading: false, isFetching: false, isError: false, refetch: vi.fn(),
});

function renderPage(permissions: string[] = [MANAGE]) {
    const store = createStore();
    store.set(currentUserAtom, makeSession({ permissions }));
    return render(<Provider store={store}><CategoryPage /></Provider>);
}

beforeEach(() => { mocks.useCategories.mockReturnValue(listOf()); mocks.status.current = "all"; });
afterEach(() => { vi.clearAllMocks(); vi.unstubAllGlobals(); });

describe("CategoryPage list", () => {
    test("uses the standard header size and title-case pin labels", () => {
        stubTableContainerWidth(1200);
        const { container } = renderPage();
        expect(container.querySelector('thead [class~="text-[9px]"]')).toBeNull();
        expect(screen.getByRole("button", { name: "Atur pin Kategori" })).toBeTruthy();
    });

    test("aligns the Urutan header and cells to the right in full mode", () => {
        stubTableContainerWidth(1200);
        renderPage();
        expect(screen.getByRole("columnheader", { name: /Urutan/i }).querySelector(".justify-end")).toBeTruthy();
        expect(screen.getByRole("cell", { name: "1" }).classList.contains("text-right")).toBe(true);
    });

    test("shows Urutan on one pop-in line without a pin control", () => {
        stubTableContainerWidth(500);
        const { container } = renderPage();
        expect(screen.queryByRole("columnheader", { name: /Urutan/i })).toBeNull();
        const group = container.querySelector("dl > div");
        expect(group?.textContent).toBe("Urutan: 1");
        expect(group?.querySelector(".whitespace-nowrap")).toBeTruthy();
        expect(screen.queryByRole("button", { name: /Atur pin Urutan/i })).toBeNull();
    });

    test("shows Urutan in the pop-in line at a 668 px container (AC4, D4)", () => {
        stubTableContainerWidth(668);
        const { container } = renderPage();

        expect(screen.queryByRole("columnheader", { name: /Urutan/i })).toBeNull();
        expect(container.querySelector("tr[data-pop-in-row] dl > div")?.textContent).toBe("Urutan: 1");
    });

    test("lets long category names wrap", () => {
        renderPage();
        expect(screen.getByRole("cell", { name: "Jaringan" }).classList.contains("whitespace-normal")).toBe(true);
    });

    test("AC18: the tabs show the counts and the rows keep the order of the answer", async () => {
        renderPage();
        expect(screen.getByRole("tab", { name: "Semua (3)" })).toBeTruthy();
        expect(screen.getByRole("tab", { name: "Aktif (2)" })).toBeTruthy();
        expect(screen.getByRole("tab", { name: "Nonaktif (1)" })).toBeTruthy();
        await screen.findByText("Jaringan");
        const names = screen.getAllByRole("row").slice(1).filter((row) => !row.hasAttribute("data-pop-in-row")).map((row) => row.textContent ?? "");
        expect(names[0]).toContain("Jaringan");
        expect(names[1]).toContain("Printer");
        expect(names[2]).toContain("Akun");
    });

    test("AC18: the Nonaktif tab shows only inactive rows", async () => {
        mocks.status.current = "inactive";
        renderPage();
        expect(await screen.findByText("Printer")).toBeTruthy();
        expect(screen.queryByText("Jaringan")).toBeNull();
    });

    test("AC18: a click on a tab writes the status to the URL", () => {
        renderPage();
        fireEvent.mouseDown(screen.getByRole("tab", { name: "Aktif (2)" }));
        fireEvent.click(screen.getByRole("tab", { name: "Aktif (2)" }));
        expect(mocks.setStatus).toHaveBeenCalledWith("active");
    });

    test("an empty Nonaktif tab shows its empty state", () => {
        mocks.status.current = "inactive";
        mocks.useCategories.mockReturnValue(listOf([ITEMS[0] as ResponseCategoryItemDTO]));
        renderPage();
        expect(screen.getByText("Tidak ada kategori nonaktif")).toBeTruthy();
        expect(screen.getByText("Kategori yang dinonaktifkan muncul di sini.")).toBeTruthy();
    });

    test("the empty all tab offers Tambah Kategori to a manager and nothing to a reader (DS-W05)", () => {
        mocks.status.current = "all";
        mocks.useCategories.mockReturnValue(listOf([]));
        const view = renderPage();
        expect(screen.getAllByRole("button", { name: /Tambah Kategori/ })).toHaveLength(2);
        view.unmount();
        renderPage([]);
        expect(screen.queryByRole("button", { name: /Tambah Kategori/ })).toBeNull();
    });

    test.each([
        ["all", "Belum ada kategori"],
        ["active", "Tidak ada kategori aktif"],
    ])("an empty %s tab never shows the text of the Nonaktif tab (DS-G06)", (status, headline) => {
        mocks.status.current = status;
        mocks.useCategories.mockReturnValue(listOf([]));
        renderPage();
        expect(screen.getByText(headline)).toBeTruthy();
        expect(screen.queryByText("Tidak ada kategori nonaktif")).toBeNull();
        expect(screen.queryByText("Kategori yang dinonaktifkan muncul di sini.")).toBeNull();
    });

    test("AB5: a name with markup renders as text", async () => {
        const evil = "<img src=x onerror=alert(1)>";
        mocks.useCategories.mockReturnValue(listOf([{ id: "z", name: evil, sort_order: 1, is_active: true }]));
        const { container } = renderPage();
        expect(await screen.findByText(evil)).toBeTruthy();
        expect(container.querySelector("img")).toBeNull();
    });

    test("an error shows the retry action", () => {
        mocks.useCategories.mockReturnValue({ ...listOf(), data: undefined, isError: true });
        renderPage();
        expect(screen.getByText("Kategori tidak dapat dimuat")).toBeTruthy();
        expect(screen.getByRole("button", { name: "Coba Lagi" })).toBeTruthy();
    });

    test("without the manage key the page shows no action", async () => {
        renderPage([]);
        await screen.findByText("Jaringan");
        expect(screen.queryByRole("button", { name: /Tambah Kategori/ })).toBeNull();
        expect(screen.queryByRole("button", { name: /^Ubah/ })).toBeNull();
        expect(screen.queryByRole("button", { name: /nonaktifkan|aktifkan/i })).toBeNull();
    });
});

describe("CategoryPage limit", () => {
    test("AC17: when items.length equals limit, Tambah Kategori hides and the limit text shows", () => {
        mocks.useCategories.mockReturnValue(listOf(ITEMS, 3));
        renderPage();
        expect(screen.queryByRole("button", { name: /Tambah Kategori/ })).toBeNull();
        expect(screen.getByText("Batas 3 kategori tercapai.")).toBeTruthy();
    });

    test("AC17: below the limit the action shows", () => {
        renderPage();
        expect(screen.getByRole("button", { name: /Tambah Kategori/ })).toBeTruthy();
        expect(screen.queryByText(/Batas .* kategori tercapai/)).toBeNull();
    });
});

describe("CategoryPage row actions", () => {
    test("keeps the row action buttons on one line", () => {
        stubTableContainerWidth(1200);
        renderPage();
        const edit = screen.getByRole("button", { name: "Ubah Jaringan" });
        const deactivate = screen.getByRole("button", { name: "Nonaktifkan Jaringan" });
        const actions = edit.parentElement;
        expect(actions).toBe(deactivate.parentElement);
        expect(actions?.classList.contains("flex-wrap")).toBe(false);
        expect(actions?.classList.contains("whitespace-nowrap")).toBe(true);
    });

    test("AC15: Aktifkan shows on an inactive row and activates it", async () => {
        mocks.activate.mockResolvedValue({});
        renderPage();
        fireEvent.click(await screen.findByRole("button", { name: "Aktifkan Printer" }));
        await waitFor(() => expect(mocks.activate).toHaveBeenCalledWith("b2"));
        expect(screen.queryByRole("button", { name: "Nonaktifkan Printer" })).toBeNull();
    });

    test("AC13: Nonaktifkan shows on every active row, including the last active one, and calls the server", async () => {
        mocks.deactivate.mockRejectedValue(new ApiClientError(409, "x", { code: "CATEGORY_LAST_ACTIVE" }));
        mocks.useCategories.mockReturnValue(listOf([ITEMS[0] as ResponseCategoryItemDTO]));
        renderPage();
        const button = await screen.findByRole("button", { name: "Nonaktifkan Jaringan" });
        expect((button as HTMLButtonElement).disabled).toBe(false);
        fireEvent.click(button);
        await waitFor(() => expect(mocks.deactivate).toHaveBeenCalledWith("a1"));
    });
});

describe("CategoryPage dialog focus return", () => {
    test("Escape on the Ubah Kategori dialog returns focus to the Ubah button of the row (QA r2 keyboard)", async () => {
        renderPage();
        const trigger = await screen.findByRole("button", { name: "Ubah Jaringan" });
        trigger.focus();
        fireEvent.click(trigger);
        const dialog = await screen.findByRole("dialog");
        fireEvent.keyDown(dialog, { key: "Escape" });
        await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
        await waitFor(() => expect(document.activeElement).toBe(trigger));
    });

    test("Escape on the add dialog returns focus to the Tambah Kategori button (QA r2)", async () => {
        renderPage();
        const trigger = screen.getByRole("button", { name: /Tambah Kategori/ });
        trigger.focus();
        fireEvent.click(trigger);
        const dialog = await screen.findByRole("dialog");
        fireEvent.keyDown(dialog, { key: "Escape" });
        await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
        await waitFor(() => expect(document.activeElement).toBe(trigger));
    });
});

describe("CategoryPage dialogs", () => {
    test("AC3: an empty Urutan sends no sort_order", async () => {
        mocks.create.mockResolvedValue({});
        renderPage();
        fireEvent.click(screen.getByRole("button", { name: /Tambah Kategori/ }));
        const dialog = await screen.findByRole("dialog");
        fireEvent.change(within(dialog).getByRole("textbox", { name: /Nama kategori/ }), { target: { value: "Jaringan Baru" } });
        fireEvent.click(within(dialog).getByRole("button", { name: "Tambah" }));
        await waitFor(() => expect(mocks.create).toHaveBeenCalled());
        const body = mocks.create.mock.calls[0]?.[0] as Record<string, unknown>;
        expect(body).toEqual({ name: "Jaringan Baru" });
        expect("sort_order" in body).toBe(false);
    });

    test("AC6: a 409 on the name shows at the name field", async () => {
        mocks.create.mockRejectedValue(new ApiClientError(409, "x", { code: "CATEGORY_NAME_TAKEN", details: { field: "name" } }));
        renderPage();
        fireEvent.click(screen.getByRole("button", { name: /Tambah Kategori/ }));
        const dialog = await screen.findByRole("dialog");
        fireEvent.change(within(dialog).getByRole("textbox", { name: /Nama kategori/ }), { target: { value: "Jaringan" } });
        fireEvent.click(within(dialog).getByRole("button", { name: "Tambah" }));
        expect(await within(dialog).findByText("Nama kategori sudah dipakai.")).toBeTruthy();
    });

    test("the edit dialog is prefilled and sends only the changed field", async () => {
        mocks.update.mockResolvedValue({});
        renderPage();
        fireEvent.click(await screen.findByRole("button", { name: "Ubah Jaringan" }));
        const dialog = await screen.findByRole("dialog");
        const order = within(dialog).getByRole("textbox", { name: /Urutan/ }) as HTMLInputElement;
        expect((within(dialog).getByRole("textbox", { name: /Nama kategori/ }) as HTMLInputElement).value).toBe("Jaringan");
        expect(order.value).toBe("1");
        fireEvent.change(order, { target: { value: "7" } });
        fireEvent.click(within(dialog).getByRole("button", { name: "Simpan" }));
        await waitFor(() => expect(mocks.update).toHaveBeenCalledWith({ id: "a1", body: { sort_order: 7 } }));
    });

    test("a save with no change sends no request and tells the user", async () => {
        renderPage();
        fireEvent.click(await screen.findByRole("button", { name: "Ubah Jaringan" }));
        const dialog = await screen.findByRole("dialog");
        fireEvent.click(within(dialog).getByRole("button", { name: "Simpan" }));
        await waitFor(() => expect(mocks.notifyUnchanged).toHaveBeenCalled());
        expect(mocks.update).not.toHaveBeenCalled();
    });
});
