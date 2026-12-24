/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { Provider, createStore } from "jotai";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { QueryTicketWorklistDTO } from "@ticketing/shared/ticket/work/work.schema";
import { currentUserAtom } from "@/features/auth/auth.store";
import { TicketWorklistPage } from "@/features/ticket/work/components/worklist";
import * as service from "@/features/ticket/work/work.service";
import { PERMISSIONS } from "@/shared/permissions";
import { stubTableContainerWidth } from "@/test/components/table/table-container.fixture";
import { makeSession } from "@/test/auth/session.fixture";
import { stubFormObservers } from "../ticket.fixture";
import { makeWorklistItem } from "./work.fixture";

const router = vi.hoisted(() => ({ search: vi.fn(), navigate: vi.fn() }));
vi.mock("@tanstack/react-router", async (importOriginal) => ({
    ...await importOriginal<typeof import("@tanstack/react-router")>(),
    useSearch: router.search,
    useNavigate: () => router.navigate,
    Link: ({ to, children }: { to: string; children: ReactNode }) => <a href={to}>{children}</a>,
}));
vi.mock("@/features/ticket/work/work.service", () => ({ worklist: vi.fn(), start: vi.fn(), close: vi.fn(), closeWithoutResponse: vi.fn() }));

const K = PERMISSIONS.ticketing;
beforeEach(() => { stubFormObservers(); });
afterEach(() => { cleanup(); vi.clearAllMocks(); vi.unstubAllGlobals(); });

function setup(query: Partial<QueryTicketWorklistDTO>, items: ReturnType<typeof makeWorklistItem>[], total = items.length,
    permissions: string[] = [K.ticketReadAssigned, K.ticketWork, K.ticketCloseAssigned]) {
    const full = { tab: "active", page: 1, take: 20, ...query } as QueryTicketWorklistDTO;
    router.search.mockReturnValue(full);
    vi.mocked(service.worklist).mockResolvedValue({ items, total, page: full.page, take: full.take, query: full });
    const store = createStore();
    store.set(currentUserAtom, makeSession({ permissions }));
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<Provider store={store}><QueryClientProvider client={client}><TicketWorklistPage /></QueryClientProvider></Provider>);
}
const desktop = () => screen.getByRole("table");
const openMenu = (number: number) => {
    const trigger = screen.getAllByRole("button", { name: `Pilih aksi TKT-${number}` })[0]!;
    fireEvent.keyDown(trigger, { key: "Enter" });
};

describe("Antrean Saya", () => {
    it("shows the three tabs without counts, the title, and the table columns of the Aktif tab (AC1)", async () => {
        stubTableContainerWidth(1200);
        setup({}, [makeWorklistItem()]);
        expect(await screen.findByRole("heading", { name: "Antrean Saya" })).toBeTruthy();
        await screen.findAllByText("VPN gudang");
        expect(screen.getAllByRole("tab").map((tab) => tab.textContent)).toEqual(["Aktif", "Perlu Ditutup", "Riwayat"]);
        expect(screen.getByRole("tab", { name: "Aktif" }).getAttribute("aria-selected")).toBe("true");
        const headers = within(desktop()).getAllByRole("columnheader").map((header) => header.textContent);
        expect(headers).toEqual(["Tiket", "Pemohon", "Status", "Prioritas", "Target", "Aksi"]);
        expect(service.worklist).toHaveBeenCalledWith({ tab: "active", page: 1, take: 20 });
    });

    it("keeps the order of the server and shows number, title, requester, department, status, and priority (AC1, AC4)", async () => {
        stubTableContainerWidth(1200);
        setup({}, [makeWorklistItem({ number: 30, title: "Nomor tiga puluh" }), makeWorklistItem({ number: 12, title: "Nomor dua belas", priority: "low", status: "in_progress" })]);
        await screen.findAllByText("Nomor tiga puluh");
        const rows = within(desktop()).getAllByRole("row").slice(1).filter((row) => !row.hasAttribute("data-pop-in-row"));
        expect(rows.map((row) => within(row).getByRole("link").textContent)).toEqual(["TKT-30Nomor tiga puluh", "TKT-12Nomor dua belas"]);
        expect(within(rows[1]!).getByText("Rendah")).toBeTruthy();
        expect(within(rows[1]!).getByText("Diproses")).toBeTruthy();
        expect(within(rows[0]!).getByText("Gudang")).toBeTruthy();
    });

    it("AC100: a helper row has the badge Pendamping and no row action, in the table and in the phone list", async () => {
        setup({}, [
            makeWorklistItem({ number: 7, title: "Dibantu Andi", role: "helper", allowed_actions: ["start"] }),
            makeWorklistItem({ number: 8, title: "Dipegang Andi", role: "pic", allowed_actions: ["start"] }),
        ]);
        await screen.findAllByText("Dibantu Andi");
        const tableRows = within(desktop()).getAllByRole("row").slice(1).filter((row) => !row.hasAttribute("data-pop-in-row"));
        expect(within(tableRows[0]!).getByText("Pendamping")).toBeTruthy();
        expect(within(tableRows[0]!).queryByRole("button", { name: "Pilih aksi TKT-7" })).toBeNull();
        expect(within(tableRows[1]!).queryByText("Pendamping")).toBeNull();
        expect(within(tableRows[1]!).getByRole("button", { name: "Pilih aksi TKT-8" })).toBeTruthy();
        // The phone list renders the same rows: one badge for TKT-7, and still one action button for TKT-8 per list.
        expect(screen.getAllByText("Pendamping")).toHaveLength(2);
        expect(screen.queryAllByRole("button", { name: "Pilih aksi TKT-7" })).toHaveLength(0);
        expect(screen.getAllByRole("button", { name: "Pilih aksi TKT-8" })).toHaveLength(2);
    });

    it("shows the mark pill from target_mark and nothing when it is null (AC56, AC57)", async () => {
        setup({}, [
            makeWorklistItem({ number: 1, target_mark: "overdue" }),
            makeWorklistItem({ number: 2, target_mark: "on_time" }),
            makeWorklistItem({ number: 3, target_mark: null }),
        ]);
        await screen.findAllByText("TKT-1");
        const rows = within(desktop()).getAllByRole("row").slice(1).filter((row) => !row.hasAttribute("data-pop-in-row"));
        expect(within(rows[0]!).getByText("Lewat target")).toBeTruthy();
        expect(within(rows[1]!).getByText("Tepat waktu")).toBeTruthy();
        expect(within(rows[2]!).queryByText(/Lewat target|Tepat waktu/)).toBeNull();
    });

    it("shows text as typed, never as HTML (BR30)", async () => {
        setup({}, [makeWorklistItem({ title: "<img src=x onerror=alert(1)> uji" })]);
        expect(await screen.findAllByText(/<img src=x onerror=alert\(1\)> uji/)).not.toHaveLength(0);
        expect(document.querySelector("img[src='x']")).toBeNull();
    });

    it("shows the total and the pager (AC5)", async () => {
        setup({ page: 2 }, [makeWorklistItem()], 25);
        expect(await screen.findByRole("heading", { name: "Tiket (25)" })).toBeTruthy();
        expect(screen.getAllByText(/25/).length).toBeGreaterThan(1);
    });

    it("shows the 'Diperbarui' column in Perlu Ditutup and Riwayat only (AC6)", async () => {
        stubTableContainerWidth(1200);
        setup({ tab: "to_close" }, [makeWorklistItem({ status: "resolved", allowed_actions: ["close"] })]);
        await screen.findByText("TKT-12", { selector: "a" }).catch(() => undefined);
        await screen.findAllByText("VPN gudang");
        expect(within(desktop()).getAllByRole("columnheader").map((header) => header.textContent))
            .toEqual(["Tiket", "Pemohon", "Status", "Prioritas", "Target", "Diperbarui", "Aksi"]);
    });
});

describe("Antrean Saya filters and tabs", () => {
    it("drops status and page and keeps search and priority when the tab changes (ui.md → List state)", async () => {
        const query = { tab: "active", status: "in_progress", priority: "high", search: "VPN", page: 3, take: 20 } as const;
        setup(query, [makeWorklistItem()], 70);
        await screen.findByRole("heading", { name: "Antrean Saya" });
        fireEvent.mouseDown(screen.getByRole("tab", { name: "Riwayat" }), { button: 0 });
        const options = router.navigate.mock.calls[0]?.[0] as { search: (previous: QueryTicketWorklistDTO) => QueryTicketWorklistDTO };
        expect(options.search(query)).toEqual({ tab: "history", status: undefined, priority: "high", search: "VPN", page: 1, take: 20 });
    });

    it("hides the status select in Perlu Ditutup and shows it in the other tabs (D3)", async () => {
        setup({ tab: "to_close" }, [makeWorklistItem({ status: "resolved", allowed_actions: ["close"] })]);
        await screen.findByRole("heading", { name: "Antrean Saya" });
        expect(screen.queryByRole("combobox", { name: "Status" })).toBeNull();
        expect(screen.getByRole("combobox", { name: "Prioritas" })).toBeTruthy();
        cleanup();
        setup({ tab: "history", priority: "high" }, [makeWorklistItem({ status: "closed", allowed_actions: [] })]);
        await screen.findByRole("heading", { name: "Antrean Saya" });
        expect(screen.getByRole("combobox", { name: "Status" })).toBeTruthy();
        expect(screen.getByRole("combobox", { name: "Prioritas" }).textContent).toBe("Prioritas: Tinggi");
    });

    it("shows Atur Ulang only while a filter is set, and it clears search, status, and priority but keeps the tab", async () => {
        setup({}, [makeWorklistItem()]);
        await screen.findByRole("heading", { name: "Antrean Saya" });
        expect(screen.queryByRole("button", { name: "Atur Ulang" })).toBeNull();
        cleanup();
        setup({ tab: "history", status: "closed", priority: "low", search: "vpn" }, [makeWorklistItem({ status: "closed", allowed_actions: [] })]);
        await screen.findByRole("heading", { name: "Antrean Saya" });
        fireEvent.click(screen.getByRole("button", { name: "Atur Ulang" }));
        const options = router.navigate.mock.calls.at(-1)?.[0] as { search: (previous: QueryTicketWorklistDTO) => QueryTicketWorklistDTO };
        expect(options.search({ tab: "history", status: "closed", priority: "low", search: "vpn", page: 2, take: 20 }))
            .toEqual({ tab: "history", status: undefined, priority: undefined, search: undefined, page: 1, take: 20 });
    });
});

describe("Antrean Saya row menu (D1, AC2, AC10, AC47, AC51)", () => {
    // QA r4: after Escape closed the menu, Radix returned the focus to the trigger and the tooltip opened and stayed.
    it("keeps the focus return but opens no tooltip for it, and still opens it on hover (QA r4)", async () => {
        setup({}, [makeWorklistItem({ allowed_actions: ["start"] })]);
        await screen.findAllByText("VPN gudang");
        const trigger = screen.getAllByRole("button", { name: "Pilih aksi TKT-12" })[0]!;
        openMenu(12);
        fireEvent.keyDown((await screen.findAllByRole("menuitem"))[0]!, { key: "Escape" });
        await waitFor(() => expect(document.activeElement).toBe(trigger));
        await new Promise((resolve) => setTimeout(resolve, 100));
        expect(screen.queryByRole("tooltip")).toBeNull();
        fireEvent.pointerEnter(trigger);
        fireEvent.pointerMove(trigger);
        expect((await screen.findAllByRole("tooltip", {}, { timeout: 3000 }))[0]?.textContent).toContain("Pilih aksi TKT-12");
    });

    it("shows 'Mulai Proses' for a new row, never 'Ambil tiket', and opens the start confirm (AC2, AC10)", async () => {
        setup({}, [makeWorklistItem({ allowed_actions: ["start"] })]);
        await screen.findAllByText("VPN gudang");
        openMenu(12);
        fireEvent.click(await screen.findByRole("menuitem", { name: "Mulai Proses" }));
        expect(screen.queryByText(/Ambil tiket/i)).toBeNull();
        expect(await screen.findByText("Mulai proses TKT-12?")).toBeTruthy();
    });

    it("disables 'Tutup Tiket' before the grace period with its moment text, from the server flag (AC51, D1)", async () => {
        setup({ tab: "to_close" }, [makeWorklistItem({
            status: "resolved", allowed_actions: ["close"], close_open: false, close_allowed_at: new Date("2027-01-18T03:00:00Z"),
        })]);
        await screen.findAllByText("VPN gudang");
        openMenu(12);
        const item = await screen.findByRole("menuitem", { name: /Tutup Tiket/ });
        expect(item.getAttribute("aria-disabled")).toBe("true");
        expect(within(item).getByText("Dapat ditutup mulai Senin, 18 Jan 2027, 10.00")).toBeTruthy();
    });

    it("enables 'Tutup Tiket' when close_open is true, whatever the browser clock says (S10 AC34)", async () => {
        vi.useFakeTimers({ toFake: ["Date"] });
        vi.setSystemTime(new Date("2026-12-16T00:00:00Z"));
        try {
            setup({ tab: "to_close" }, [makeWorklistItem({
                status: "resolved", allowed_actions: ["close"], close_open: true, close_allowed_at: new Date("2027-01-18T03:00:00Z"),
            })]);
            await screen.findAllByText("VPN gudang");
            openMenu(12);
            const item = await screen.findByRole("menuitem", { name: "Tutup Tiket" });
            expect(item.getAttribute("aria-disabled")).toBeNull();
            fireEvent.click(item);
            expect(await screen.findByText("Tutup tiket TKT-12?")).toBeTruthy();
        } finally {
            vi.useRealTimers();
        }
    });

    it("offers 'Tutup Tanpa Tanggapan' from no_response_close_open and opens its dialog (S10 AC35)", async () => {
        setup({}, [makeWorklistItem({
            status: "waiting_requester", allowed_actions: ["close_without_response"], no_response_close_open: true,
            no_response_close_at: new Date("2027-01-18T03:00:00Z"),
        })]);
        await screen.findAllByText("VPN gudang");
        openMenu(12);
        fireEvent.click(await screen.findByRole("menuitem", { name: "Tutup Tanpa Tanggapan" }));
        expect(await screen.findByText("Tutup TKT-12 tanpa tanggapan?")).toBeTruthy();
    });

    it("shows no menu for a row with no work action, and no menu for a person without the key", async () => {
        setup({ tab: "history" }, [makeWorklistItem({ status: "closed", allowed_actions: [] })]);
        await screen.findAllByText("VPN gudang");
        expect(screen.queryByRole("button", { name: "Pilih aksi TKT-12" })).toBeNull();
        cleanup();
        setup({}, [makeWorklistItem({ allowed_actions: ["start"] })], 1, [K.ticketReadAssigned]);
        await screen.findAllByText("VPN gudang");
        expect(screen.queryByRole("button", { name: "Pilih aksi TKT-12" })).toBeNull();
    });
});

describe("Antrean Saya states", () => {
    it.each([
        ["active", "Tidak ada tiket aktif", "Tiket yang ditugaskan kepada Anda muncul di sini."],
        ["to_close", "Tidak ada tiket yang perlu ditutup", "Tiket yang sudah selesai dan siap ditutup muncul di sini."],
        ["history", "Belum ada riwayat", "Tiket yang sudah Anda tutup muncul di sini."],
    ] as const)("shows the empty state of the %s tab with a headline and a description (DS-W05)", async (tab, headline, text) => {
        setup({ tab }, []);
        expect(await screen.findByText(headline)).toBeTruthy();
        expect(screen.getByText(text)).toBeTruthy();
    });

    it("shows the filter-empty state when a filter finds nothing", async () => {
        setup({ priority: "low" }, []);
        expect(await screen.findByText("Tiket tidak ditemukan")).toBeTruthy();
        expect(screen.getByText("Ubah pencarian atau filter.")).toBeTruthy();
    });

    it("shows the error state with a retry", async () => {
        router.search.mockReturnValue({ tab: "active", page: 1, take: 20 });
        vi.mocked(service.worklist).mockRejectedValue(new Error("down"));
        const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
        render(<Provider store={createStore()}><QueryClientProvider client={client}><TicketWorklistPage /></QueryClientProvider></Provider>);
        expect(await screen.findByText("Antrean tidak dapat dimuat")).toBeTruthy();
        expect(screen.getByRole("button", { name: "Coba Lagi" })).toBeTruthy();
    });
});


describe("Antrean Saya responsive columns", () => {
    it("keeps the core columns and renders valid pop-in pairs on Perlu Ditutup", async () => {
        stubTableContainerWidth(700);
        setup({ tab: "to_close" }, [makeWorklistItem({ status: "resolved" })]);
        await screen.findAllByText("VPN gudang");
        const table = desktop();
        expect([...table.querySelectorAll("thead th")].map((cell) => cell.textContent))
            .toEqual(["Tiket", "Status", "Target", "Aksi"]);
        expect([...table.querySelectorAll("dl dt")].map((label) => label.textContent))
            .toEqual(["Pemohon", "Prioritas", "Diperbarui"]);
        const groups = [...table.querySelectorAll<HTMLDivElement>("dl > div")];
        expect(groups.map((group) => [...group.children].map((child) => child.tagName)))
            .toEqual([["DT", "DD"], ["DT", "DD"], ["DT", "DD"]]);
        const department = within(groups[0]!).getByText("Gudang");
        expect([...department.classList]).toEqual(expect.arrayContaining([
            "[dl_&]:inline", "[dl_&]:before:content-['(']", "[dl_&]:after:content-[')']",
        ]));
        expect(groups[2]?.querySelector("dd.tabular-nums")).toBeTruthy();
    });

    it("aligns Target and Diperbarui to the right with tabular figures", async () => {
        stubTableContainerWidth(1200);
        setup({ tab: "to_close" }, [makeWorklistItem({ status: "resolved" })]);
        await screen.findAllByText("VPN gudang");
        const table = desktop();
        for (const id of ["target", "updated"]) {
            expect(table.querySelector(`th[data-column-id="${id}"] .justify-end`)).toBeTruthy();
            expect(table.querySelector(`td[data-column-id="${id}"].text-right.tabular-nums`)).toBeTruthy();
        }
        expect(table.querySelector('td[data-column-id="target"] .flex.justify-end')).toBeTruthy();
    });
});
