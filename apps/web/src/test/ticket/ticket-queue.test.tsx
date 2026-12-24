/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { Provider, createStore } from "jotai";
import { Component, type ReactNode } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { currentUserAtom } from "@/features/auth/auth.store";
import { ApiClientError } from "@/lib/api";
import { PERMISSIONS } from "@/shared/permissions";
import { makeSession } from "@/test/auth/session.fixture";
import type { QueryTicketAssignmentDTO } from "@ticketing/shared/ticket/ticket.schema";
import { TicketAssignmentPage } from "@/features/ticket/components/queue";
import { QueueRows } from "@/features/ticket/components/queue/queue-rows";
import * as service from "@/features/ticket/ticket.service";
import * as directory from "@/features/department/person/person.service";
import { assignmentStore, makeTicket, stubFormObservers } from "./ticket.fixture";

const router = vi.hoisted(() => ({ search: vi.fn(), navigate: vi.fn() }));
vi.mock("@tanstack/react-router", async (importOriginal) => ({
    ...await importOriginal<typeof import("@tanstack/react-router")>(),
    useSearch: router.search,
    useNavigate: () => router.navigate,
    Link: ({ to, children }: { to: string; children: ReactNode }) => <a href={to}>{children}</a>,
}));
vi.mock("@/features/ticket/ticket.service", () => ({ assignments: vi.fn() }));
vi.mock("@/features/department/person/person.service", () => ({ list: vi.fn() }));
afterEach(() => vi.unstubAllGlobals());

class Boundary extends Component<{ children: ReactNode }, { error: ApiClientError | null }> {
    state: { error: ApiClientError | null } = { error: null };
    static getDerivedStateFromError(error: ApiClientError) { return { error }; }
    render() { return this.state.error ? <p>boundary:{this.state.error.status}</p> : this.props.children; }
}

const K = PERMISSIONS.ticketing;
const staffId = "7fe500f9-e9fa-4e1a-8fa7-985bb6428df1";

function renderPage(query: QueryTicketAssignmentDTO, items: ReturnType<typeof makeTicket>[] = []) {
    router.search.mockReturnValue(query);
    vi.mocked(service.assignments).mockResolvedValue({ items, total: items.length, page: query.page, take: query.take, query });
    vi.mocked(directory.list).mockResolvedValue({
        items: [{ id: staffId, name: "Nina" }], total: 1, page: 1, take: 100, query: { it_staff: true, page: 1, take: 100 },
    } as never);
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<Provider store={assignmentStore([K.ticketReadAll, K.personRead])}><QueryClientProvider client={client}><TicketAssignmentPage /></QueryClientProvider></Provider>);
}

function renderRowsWith(permissions: string[], ticket: ReturnType<typeof makeTicket>) {
    stubFormObservers();
    const store = createStore();
    store.set(currentUserAtom, makeSession({ permissions }));
    const query = { view: "assigned" as const, page: 1, take: 20 };
    const onAction = vi.fn();
    render(<Provider store={store}>
        <QueueRows data={{ items: [ticket], page: 1, take: 20, total: 1, query }} view="assigned"
            onAction={onAction} onPageChange={vi.fn()} onPageSizeChange={vi.fn()} />
    </Provider>);
    return onAction;
}

function stubTableWidth() {
    const callbacks = new Map<ResizeObserver, ResizeObserverCallback>();
    vi.stubGlobal("ResizeObserver", class implements ResizeObserver {
        constructor(callback: ResizeObserverCallback) { callbacks.set(this, callback); }
        observe() {}
        unobserve() {}
        disconnect() { callbacks.delete(this); }
    });
    return (width: number) => {
        const target = screen.getByRole("table").parentElement!;
        const entry: ResizeObserverEntry = {
            target, contentRect: new DOMRect(0, 0, width),
            borderBoxSize: [], contentBoxSize: [], devicePixelContentBoxSize: [],
        };
        act(() => [...callbacks].forEach(([observer, callback]) => callback([entry], observer)));
    };
}

const openMenu = () => fireEvent.keyDown(screen.getAllByRole("button", { name: "Pilih aksi TKT-1087" })[0]!, { key: "Enter" });
const menuLabels = async () => (await screen.findAllByRole("menuitem")).map((item) => item.textContent);

/** The search function that the last navigate call received, applied to `previous`. */
function lastSearch(previous: QueryTicketAssignmentDTO) {
    const options = router.navigate.mock.lastCall?.[0] as { search: (value: QueryTicketAssignmentDTO) => QueryTicketAssignmentDTO };
    return options.search(previous);
}

async function choose(trigger: string, option: string) {
    fireEvent.keyDown(await screen.findByRole("combobox", { name: trigger }), { key: "Enter" });
    fireEvent.click(await screen.findByRole("option", { name: option }));
}

afterEach(() => vi.resetAllMocks());

it("opens the same editor from the assigned row and card when the PIC can also change", () => {
    const onAction = renderRowsWith([K.ticketAssign], makeTicket({
        assignee: { id: staffId, name: "Nina" }, allowed_actions: ["reassign", "change_priority"],
    }));
    const buttons = screen.getAllByRole("button", { name: "Ubah Penugasan TKT-1087" });
    expect(buttons).toHaveLength(2);
    expect(screen.queryByRole("button", { name: /Alihkan/ })).toBeNull();
    for (const button of buttons) {
        fireEvent.click(button);
        expect(onAction).toHaveBeenLastCalledWith("change_priority", expect.objectContaining({ number: 1087 }), button);
    }
});

it("lists only the actions that are allowed for the row and held by the person", async () => {
    const onAction = renderRowsWith([K.ticketAssign, K.ticketReject], makeTicket({
        assignee: { id: "staff-1", name: "Nina" }, allowed_actions: ["reassign", "reject", "edit"],
    }));
    const buttons = screen.getAllByRole("button", { name: "Alihkan TKT-1087" });
    for (const button of buttons) {
        fireEvent.click(button);
        expect(onAction).toHaveBeenLastCalledWith("reassign", expect.objectContaining({ number: 1087 }), button);
    }
    expect(onAction).toHaveBeenCalledTimes(2);
    openMenu();
    expect(await menuLabels()).toEqual(["Tolak Tiket"]);
});

// QA r4: after Escape closed the menu, Radix returned the focus to the trigger and the tooltip opened and stayed.
it("keeps the focus return but opens no tooltip for it, and still opens it on hover (QA r4)", async () => {
    renderRowsWith([K.ticketAssign, K.ticketReject], makeTicket({ allowed_actions: ["assign", "reject"] }));
    const trigger = screen.getAllByRole("button", { name: "Pilih aksi TKT-1087" })[0]!;
    openMenu();
    fireEvent.keyDown((await screen.findAllByRole("menuitem"))[0]!, { key: "Escape" });
    await waitFor(() => expect(document.activeElement).toBe(trigger));
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(screen.queryByRole("tooltip")).toBeNull();
    fireEvent.pointerEnter(trigger);
    fireEvent.pointerMove(trigger);
    expect((await screen.findAllByRole("tooltip", {}, { timeout: 3000 }))[0]?.textContent).toContain("Pilih aksi TKT-1087");
});

it("hides an action when the person lacks its permission key", () => {
    renderRowsWith([K.ticketAssign], makeTicket({ allowed_actions: ["assign", "reject"] }));
    expect(screen.getAllByRole("button", { name: "Tugaskan TKT-1087" })).toHaveLength(2);
    expect(screen.queryByRole("button", { name: "Pilih aksi TKT-1087" })).toBeNull();
});

it("hides an action when the key is held but the row does not allow it", () => {
    renderRowsWith([K.ticketAssign, K.ticketReject], makeTicket({ allowed_actions: ["assign"] }));
    expect(screen.getAllByRole("button", { name: "Tugaskan TKT-1087" })).toHaveLength(2);
    expect(screen.queryByRole("button", { name: "Pilih aksi TKT-1087" })).toBeNull();
});

it("keeps rejection available without granting assignment", async () => {
    renderRowsWith([K.ticketReject], makeTicket({ allowed_actions: ["assign", "reject"] }));
    expect(screen.queryByRole("button", { name: "Tugaskan TKT-1087" })).toBeNull();
    openMenu();
    expect(await menuLabels()).toEqual(["Tolak Tiket"]);
});

it("renders no action menu when the person holds no assignment key", () => {
    renderRowsWith([K.ticketReadAll], makeTicket({ allowed_actions: ["assign", "reject"] }));
    expect(screen.queryByRole("button", { name: "Tugaskan TKT-1087" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Pilih aksi TKT-1087" })).toBeNull();
});

it("shows Tanpa departemen for a row without department", () => {
    renderRowsWith([K.ticketAssign], makeTicket({ department: null }));
    expect(screen.getAllByText("Tanpa departemen").length).toBeGreaterThan(0);
});

it("prefixes desktop choices and keeps field names for assistive technology", () => {
    renderPage({ view: "unassigned", page: 1, take: 20 });
    expect(screen.getByRole("combobox", { name: "Status" }).textContent).toBe("Status: Baru");
    expect(screen.getByRole("combobox", { name: "Jenis permintaan" }).textContent).toBe("Semua jenis permintaan");
});

it("drops compact choices on close and applies them with page reset only on Terapkan", async () => {
    stubFormObservers();
    const query = { view: "unassigned", page: 3, take: 20, search: "VPN" } as const;
    renderPage(query);
    expect(screen.queryByRole("list", { name: "Filter aktif" })).toBeNull();
    const open = async () => {
        fireEvent.click(screen.getByRole("button", { name: "Filter" }));
        return within(await screen.findByRole("dialog", { name: "Filter tiket" }));
    };
    let sheet = await open();
    expect(sheet.queryByRole("combobox", { name: "Staf IT" })).toBeNull();
    expect(sheet.getAllByRole("combobox")).toHaveLength(2);
    expect(sheet.getByRole("combobox", { name: "Status" }).textContent).toBe("Baru");
    await choose("Status", "Ditolak");
    expect(router.navigate).not.toHaveBeenCalled();
    fireEvent.click(sheet.getByRole("button", { name: "Tutup" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(router.navigate).not.toHaveBeenCalled();

    sheet = await open();
    expect(sheet.getByRole("combobox", { name: "Status" }).textContent).toBe("Baru");
    await choose("Status", "Ditolak");
    await choose("Jenis permintaan", "Error Sistem");
    fireEvent.click(sheet.getByRole("button", { name: "Terapkan" }));
    expect(router.navigate).toHaveBeenCalledTimes(1);
    const applied = lastSearch(query);
    expect(applied).toEqual({ ...query, status: "rejected", type: "incident", page: 1, priority: undefined, assignee_id: undefined });

    cleanup();
    renderPage(applied);
    const summary = within(screen.getByRole("list", { name: "Filter aktif" }));
    expect(summary.getByText("Ditolak")).toBeTruthy();
    expect(summary.getByText("Error Sistem")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Filter (2)" }));
    sheet = within(await screen.findByRole("dialog", { name: "Filter tiket" }));
    expect(sheet.getByRole("combobox", { name: "Status" }).textContent).toBe("Ditolak");
    expect(sheet.getByRole("combobox", { name: "Jenis permintaan" }).textContent).toBe("Error Sistem");
    const reset = sheet.getByRole("button", { name: "Atur Ulang" });
    expect(reset.classList.contains("min-h-11")).toBe(true);
    fireEvent.click(reset);
    expect(sheet.getByRole("combobox", { name: "Status" }).textContent).toBe("Baru");
    expect(sheet.getByRole("combobox", { name: "Jenis permintaan" }).textContent).toBe("Semua jenis permintaan");
    expect(router.navigate).toHaveBeenCalledTimes(1);
});

it("sizes the compact controls and returns focus to search when the viewport reaches lg", async () => {
    stubFormObservers();
    const media = Object.assign(new EventTarget(), { matches: false });
    vi.stubGlobal("matchMedia", () => media);
    renderPage({ view: "unassigned", page: 1, take: 20 });
    const search = screen.getByRole("textbox", { name: "Cari tiket" });
    expect(search.classList.contains("max-lg:h-11")).toBe(true);
    expect(search.parentElement?.classList.contains("max-lg:h-11")).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Filter" }));
    const content = await screen.findByRole("dialog", { name: "Filter tiket" });
    const sheet = within(content);
    expect(content.dataset.slot).toBe("sheet-content");
    expect(sheet.getByRole("button", { name: "Tutup" }).classList.contains("size-11")).toBe(true);
    expect(sheet.getByRole("button", { name: "Terapkan" }).classList.contains("min-h-11")).toBe(true);
    expect(sheet.getAllByRole("combobox").every((control) => control.classList.contains("min-h-11"))).toBe(true);
    await choose("Status", "Ditolak");
    act(() => {
        media.matches = true;
        media.dispatchEvent(Object.assign(new Event("change"), { matches: true }));
    });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(search));
    expect(router.navigate).not.toHaveBeenCalled();
});

it.each(["desktop", "compact Sheet"])("shows the staff loading label for an active assignee filter in %s", async (layout) => {
    stubFormObservers();
    vi.mocked(directory.list).mockImplementationOnce(() => new Promise(() => {}));
    renderPage({ view: "assigned", page: 1, take: 20, assignee_id: staffId });

    let filters: ReturnType<typeof within> = screen;
    if (layout === "compact Sheet") {
        fireEvent.click(screen.getByRole("button", { name: "Filter (1)" }));
        filters = within(await screen.findByRole("dialog", { name: "Filter tiket" }));
    }

    expect(filters.getByRole("combobox", { name: "Staf IT" }).textContent).toBe("Memuat staf IT...");
});

it("places the staff picker between status and request type in compact filters", async () => {
    stubFormObservers();
    const query = { view: "assigned", page: 2, take: 20, status: "waiting_requester", assignee_id: staffId } as const;
    renderPage(query);
    fireEvent.click(screen.getByRole("button", { name: "Filter (2)" }));
    const dialog = within(await screen.findByRole("dialog", { name: "Filter tiket" }));
    const staff = await dialog.findByRole("combobox", { name: "Staf IT" });
    const status = dialog.getByRole("combobox", { name: "Status" });
    const type = dialog.getByRole("combobox", { name: "Jenis permintaan" });
    const priority = dialog.getByRole("combobox", { name: "Prioritas" });
    expect(status.compareDocumentPosition(staff) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(staff.compareDocumentPosition(type) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(type.compareDocumentPosition(priority) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(status.textContent).toBe("Menunggu Pemohon");
    await choose("Prioritas", "Tinggi");
    expect(priority.textContent).toBe("Tinggi");
    await choose("Status", "Diproses");
    expect(status.textContent).toBe("Diproses");
    fireEvent.keyDown(type, { key: "Enter" });
    fireEvent.click(await screen.findByRole("option", { name: "Error Sistem" }));
    expect(type.textContent).toBe("Error Sistem");
    expect(router.navigate).not.toHaveBeenCalled();
    fireEvent.click(dialog.getByRole("button", { name: "Terapkan" }));
    expect(lastSearch(query)).toEqual({ ...query, priority: "high", status: "in_progress", type: "incident", page: 1 });
});

it("shows the selected labels above compact results without repeating the search", async () => {
    renderPage({
        view: "assigned", status: "waiting_requester", assignee_id: staffId, type: "incident",
        priority: "high", search: "VPN", page: 1, take: 20,
    });
    const summary = within(screen.getByRole("list", { name: "Filter aktif" }));
    await summary.findByText("Nina");
    expect(summary.getAllByRole("listitem").map((item) => item.textContent)).toEqual([
        "Menunggu Pemohon", "Nina", "Error Sistem", "Tinggi",
    ]);
    expect(screen.getByRole("button", { name: "Filter (4)" })).toBeTruthy();
});

it("writes the type filter to the URL search and resets the page to 1", async () => {
    stubFormObservers();
    renderPage({ view: "unassigned", page: 3, take: 20 });
    await choose("Jenis permintaan", "Error Sistem");
    expect(router.navigate).toHaveBeenCalledTimes(1);
    expect(lastSearch({ view: "unassigned", page: 3, take: 20 })).toEqual({ view: "unassigned", type: "incident", page: 1, take: 20 });
});

it("writes the unassigned status filter to the URL search and resets the page to 1", async () => {
    stubFormObservers();
    renderPage({ view: "unassigned", page: 2, take: 20 });
    await choose("Status", "Ditolak");
    expect(lastSearch({ view: "unassigned", page: 2, take: 20 })).toEqual({ view: "unassigned", status: "rejected", page: 1, take: 20 });
});

it("drops the status from the URL search when Baru is chosen again", async () => {
    stubFormObservers();
    const base = { view: "unassigned", status: "rejected", page: 2, take: 20 } as const;
    renderPage(base);
    await choose("Status", "Baru");
    expect(lastSearch(base)).toEqual({ view: "unassigned", page: 1, take: 20 });
});

it("writes the assigned-only filters with page reset to 1", async () => {
    stubFormObservers();
    const base = { view: "assigned", page: 4, take: 20 } as const;
    renderPage(base);
    await choose("Prioritas", "Tinggi");
    expect(lastSearch(base)).toEqual({ ...base, priority: "high", page: 1 });
    await choose("Status", "Diproses");
    expect(lastSearch(base)).toEqual({ ...base, status: "in_progress", page: 1 });
    await choose("Staf IT", "Nina");
    expect(lastSearch(base)).toEqual({ ...base, assignee_id: staffId, page: 1 });
});

it("writes the debounced search text to the URL and resets the page to 1", async () => {
    renderPage({ view: "unassigned", page: 3, take: 20 });
    fireEvent.change(await screen.findByRole("textbox", { name: "Cari tiket" }), { target: { value: "  VPN  " } });
    await waitFor(() => expect(router.navigate).toHaveBeenCalled(), { timeout: 2000 });
    expect(lastSearch({ view: "unassigned", page: 3, take: 20 })).toEqual({ view: "unassigned", search: "VPN", page: 1, take: 20 });
});

it("writes the view tab to the URL, clears assigned-only filters, and resets the page", async () => {
    const query = { view: "assigned", status: "in_progress", priority: "high", assignee_id: staffId, page: 3, take: 20 } as const;
    renderPage(query);
    await screen.findByRole("tab", { name: "Belum Ditugaskan" });
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Belum Ditugaskan" }), { button: 0 });
    expect(lastSearch(query)).toEqual({
        view: "unassigned", status: undefined, priority: undefined, assignee_id: undefined, page: 1, take: 20,
    });
});

it("throws a 403 from the list to the error boundary", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const query = { view: "unassigned", page: 1, take: 20 } as const;
    router.search.mockReturnValue(query);
    vi.mocked(service.assignments).mockRejectedValue(new ApiClientError(403, "Forbidden"));
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<Provider store={createStore()}><QueryClientProvider client={client}>
        <Boundary><TicketAssignmentPage /></Boundary>
    </QueryClientProvider></Provider>);
    expect(await screen.findByText("boundary:403")).toBeTruthy();
});

it("shows the load error for another failure and refetches on Coba Lagi", async () => {
    const query = { view: "unassigned", page: 1, take: 20 } as const;
    router.search.mockReturnValue(query);
    vi.mocked(service.assignments).mockRejectedValueOnce(new ApiClientError(500, "Server error"));
    vi.mocked(service.assignments).mockResolvedValue({ items: [], total: 0, page: 1, take: 20, query });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<Provider store={createStore()}><QueryClientProvider client={client}><TicketAssignmentPage /></QueryClientProvider></Provider>);
    expect(await screen.findByText("Antrean tidak dapat dimuat")).toBeTruthy();
    expect(service.assignments).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Coba Lagi" }));
    await waitFor(() => expect(service.assignments).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.queryByText("Antrean tidak dapat dimuat")).toBeNull());
});

it("AC106: the Staf IT column shows the PIC with +N for N helpers, and the name alone without helpers", () => {
    stubFormObservers();
    const query = { view: "assigned" as const, page: 1, take: 20 };
    const pic = { id: "staff-b", name: "Budi" };
    const helpers = [{ id: "staff-a", name: "Andi" }, { id: "staff-c", name: "Citra" }];
    render(<QueueRows
        data={{
            items: [
                makeTicket({ number: 1, assignee: pic, helpers, priority: "high", allowed_actions: [] }),
                makeTicket({ number: 2, assignee: pic, helpers: [], priority: "high", allowed_actions: [] }),
            ],
            page: 1, take: 20, total: 2, query,
        }}
        view="assigned" onAction={vi.fn()} onPageChange={vi.fn()} onPageSizeChange={vi.fn()} />);
    const rows = [...screen.getByRole("table").querySelectorAll("tbody tr:not([data-pop-in-row])")];
    const staffCell = (row: Element) => row.querySelector('[data-column-id="assignee"]')?.textContent;
    expect(rows.map((row) => staffCell(row))).toEqual(["Budi +2", "Budi"]);
    // The mobile list (below lg) shows the same +N, not only the table.
    const cards = screen.getAllByRole("listitem");
    expect(within(cards[0]!).getByText("Budi +2")).toBeTruthy();
    expect(within(cards[1]!).getByText("Budi")).toBeTruthy();
    for (const card of cards) {
        expect(within(card).getByText("Prioritas")).toBeTruthy();
        expect(within(card).getByText("Tinggi")).toBeTruthy();
    }
});

it("keeps Aksi last and moves the low-priority columns into pop-ins at narrow table widths", () => {
    const resize = stubTableWidth();
    const common = { onAction: vi.fn(), onPageChange: vi.fn(), onPageSizeChange: vi.fn() };
    const renderRows = (view: QueryTicketAssignmentDTO["view"]) => {
        const query = { view, page: 1, take: 20 };
        const ticket = makeTicket(view === "assigned" ? {
            assignee: { id: "staff-1", name: "Nina" }, priority: "high", allowed_actions: ["reassign"],
        } : { allowed_actions: ["assign"] });
        return <QueueRows data={{ items: [ticket], page: 1, take: 20, total: 1, query }} view={view} {...common} />;
    };
    const table = () => screen.getByRole("table");
    const headers = () => within(table()).getAllByRole("columnheader").map((header) => header.textContent);
    const popIn = () => [...table().querySelectorAll("tbody dl dt")].map((label) => label.textContent);
    const assertDate = (label: string, id: string) => {
        expect(within(table()).getByRole("columnheader", { name: label }).querySelector(".justify-end")).toBeTruthy();
        expect(table().querySelector(`td[data-column-id="${id}"].text-right.tabular-nums`)).toBeTruthy();
    };
    const { rerender } = render(renderRows("unassigned"));
    expect(screen.queryAllByRole("button", { name: /^Atur pin/ })).toHaveLength(0);
    resize(700);
    expect(headers()).toEqual(["Tiket", "Status", "Dibuat", "Aksi"]);
    expect(popIn()).toEqual(["Pemohon", "Jenis"]);
    const department = within(table()).getByText("gudang");
    expect(department.closest("dl")).toBeTruthy();
    expect(department.classList.contains("[dl_&]:[font-size:inherit]")).toBe(true);
    assertDate("Dibuat", "created");
    resize(950);
    expect(headers()).toEqual(["Tiket", "Pemohon", "Status", "Jenis", "Dibuat", "Aksi"]);
    expect(popIn()).toEqual([]);

    rerender(renderRows("assigned"));
    resize(950);
    expect(headers()).toEqual(["Tiket", "Status", "Staf IT", "Target", "Aksi"]);
    expect(popIn()).toEqual(["Pemohon", "Jenis", "Prioritas", "Diperbarui"]);
    expect(table().querySelector("dl dd .tabular-nums")).toBeTruthy();
    assertDate("Target", "target");
    resize(1134);
    expect(headers()).toEqual(["Tiket", "Pemohon", "Status", "Jenis", "Prioritas", "Staf IT", "Target", "Diperbarui", "Aksi"]);
    expect(popIn()).toEqual([]);
    expect(table().querySelector("[data-pop-in-row]")).toBeNull();
    assertDate("Diperbarui", "updated");

    rerender(renderRows("unassigned"));
    resize(950);
    expect(headers()).toEqual(["Tiket", "Pemohon", "Status", "Jenis", "Dibuat", "Aksi"]);
});

it("gives the queue card one detail link and a separate raised action group", () => {
    const row = makeTicket({ allowed_actions: ["assign", "reject"] });
    renderRowsWith([K.ticketAssign, K.ticketReject], row);
    const card = within(screen.getByRole("listitem"));
    const links = card.getAllByRole("link");
    expect(links).toEqual([card.getByRole("link", { name: `TKT-1087 ${row.title}` })]);
    const assign = card.getByRole("button", { name: "Tugaskan TKT-1087" });
    expect(links[0]?.contains(assign)).toBe(false);
    expect(assign.parentElement?.matches(".relative.z-10")).toBe(true);
    expect(assign.parentElement?.classList.contains("max-lg:gap-2")).toBe(true);
});

it.each([
    { label: "Dibuat", column: "created", view: "unassigned", width: 950 },
    { label: "Target", column: "target", view: "assigned", width: 1134 },
    { label: "Diperbarui", column: "updated", view: "assigned", width: 1134 },
] as const)("keeps the date together in the $label column", ({ column, view, width }) => {
    const resize = stubTableWidth();
    const query = { view, page: 1, take: 20 };
    const date = new Date("2026-12-24T00:00:00Z");
    const ticket = makeTicket({ created_at: date, target_at: date, updated_at: date, allowed_actions: [] });
    render(<QueueRows data={{ items: [ticket], page: 1, take: 20, total: 1, query }} view={view}
        onAction={vi.fn()} onPageChange={vi.fn()} onPageSizeChange={vi.fn()} />);
    resize(width);

    const cell = screen.getByRole("table").querySelector(`td[data-column-id="${column}"]`);
    expect(cell?.textContent).toBe("24 Des 2026, 07.00");
    expect(cell?.querySelector(".whitespace-nowrap")?.textContent).toBe("24 Des 2026,");
});

it("gives Muat Ulang a 44px target below lg", async () => {
    renderPage({ view: "unassigned", page: 1, take: 20 });
    expect((await screen.findByRole("button", { name: "Muat Ulang" })).classList.contains("max-lg:h-11")).toBe(true);
});

it("keeps common filters and drops assigned-only filters and page when switching tabs", async () => {
    const query = {
        view: "assigned", status: "in_progress", type: "incident", priority: "high", search: "VPN",
        assignee_id: "7fe500f9-e9fa-4e1a-8fa7-985bb6428df1", page: 2, take: 20,
    } as const;
    router.search.mockReturnValue(query);
    vi.mocked(service.assignments).mockResolvedValue({ items: [], total: 5, page: 2, take: 20, query });
    vi.mocked(directory.list).mockResolvedValue({
        items: [], total: 0, page: 1, take: 100, query: { it_staff: true, page: 1, take: 100 },
    });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<Provider store={createStore()}><QueryClientProvider client={client}><TicketAssignmentPage /></QueryClientProvider></Provider>);

    expect(await screen.findByText("Halaman ini tidak berisi tiket")).toBeTruthy();
    const summary = screen.getByRole("list", { name: "Filter aktif" });
    await within(summary).findByText("Staf IT tidak tersedia");
    expect(summary.textContent).not.toContain(query.assignee_id);
    expect(screen.getByRole("textbox", { name: "Cari tiket" })).toHaveProperty("value", "VPN");
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Belum Ditugaskan" }), { button: 0 });
    const options = router.navigate.mock.calls[0]?.[0] as { search: (previous: QueryTicketAssignmentDTO) => QueryTicketAssignmentDTO };
    expect(options.search(query)).toMatchObject({
        view: "unassigned", search: "VPN", type: "incident", page: 1, take: 20,
        status: undefined, priority: undefined, assignee_id: undefined,
    });
});
