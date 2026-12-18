/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Provider, createStore } from "jotai";
import type { ReactNode } from "react";
import { ApiClientError } from "@/lib/api";
import { currentUserAtom } from "@/features/auth/auth.store";
import { PERMISSIONS } from "@/shared/permissions";
import { makeSession } from "@/test/auth/session.fixture";
import { errorAtom } from "@/shared/store";
import { TicketDetailPage } from "@/features/ticket/components/ticket-detail-page";
import * as service from "@/features/ticket/ticket.service";
import * as replies from "@/features/ticket/reply/reply.service";
import { category, createdAt, makeTicket, stubFormObservers } from "./ticket.fixture";

vi.mock("@tanstack/react-router", async (importOriginal) => ({
    ...await importOriginal<typeof import("@tanstack/react-router")>(),
    Link: ({ to, children }: { to: string; children: ReactNode }) => <a href={to}>{children}</a>,
}));
vi.mock("@/features/ticket/ticket.service", () => ({
    detail: vi.fn(), changes: vi.fn(), edit: vi.fn(), cancel: vi.fn(), categories: vi.fn(),
}));
vi.mock("@/features/ticket/reply/reply.service", () => ({ list: vi.fn() }));

beforeEach(() => {
    stubFormObservers();
    vi.mocked(replies.list).mockResolvedValue({ items: [], total: 0, page: 1, take: 20, query: { page: 1, take: 20 } });
    vi.mocked(service.changes).mockResolvedValue({
        items: [
            { type: "created", version: 1, created_at: createdAt, before: null, after: { status: "new" }, actor: { name: "Rina" } },
            { type: "edited", version: 2, created_at: createdAt, before: { title: "VPN lama" }, after: { title: "VPN gudang" }, actor: { name: "Rina" } },
        ],
        total: 2, page: 1, take: 20, query: { page: 1, take: 20 },
    });
    vi.mocked(service.categories).mockResolvedValue({ items: [] });
});
afterEach(() => { vi.resetAllMocks(); vi.unstubAllGlobals(); });

const K = PERMISSIONS.ticketing;
const adminKeys = [K.ticketReadAll, K.ticketAssign, K.ticketReject, K.ticketReclassify, K.ticketReplyAll];

function setup(permissions: string[] = []) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const store = createStore();
    if (permissions.length) store.set(currentUserAtom, makeSession({ permissions }));
    render(<Provider store={store}><QueryClientProvider client={client}>
        <TicketDetailPage number={1087} page={1} onHistoryPageChange={vi.fn()} />
    </QueryClientProvider></Provider>);
    return store;
}

describe("ticket detail", () => {
    it("shows administrative actions from the response and the key that backs each one", async () => {
        vi.mocked(service.detail).mockResolvedValue(makeTicket({ allowed_actions: ["assign", "reject", "change_type", "reply"] }));
        setup(adminKeys);
        expect(await screen.findByRole("button", { name: "Tugaskan" })).toBeTruthy();
        expect(screen.getByRole("button", { name: "Tolak Tiket" })).toBeTruthy();
        expect(screen.getByRole("button", { name: "Ubah Jenis dan Kategori" })).toBeTruthy();
        expect(screen.getByRole("link", { name: "Penugasan Tiket" })).toBeTruthy();
        expect(screen.queryByRole("button", { name: "Ubah" })).toBeNull();
    });

    it("hides an action whose key the person lacks, even when the response lists it", async () => {
        vi.mocked(service.detail).mockResolvedValue(makeTicket({ allowed_actions: ["assign", "reject", "change_type"] }));
        setup([K.ticketReadAll, K.ticketAssign]);
        expect(await screen.findByRole("button", { name: "Tugaskan" })).toBeTruthy();
        expect(screen.queryByRole("button", { name: "Tolak Tiket" })).toBeNull();
        expect(screen.queryByRole("button", { name: "Ubah Jenis dan Kategori" })).toBeNull();
    });

    it("reads the reply thread of a person who holds ticket:read-all", async () => {
        vi.mocked(service.detail).mockResolvedValue(makeTicket({ allowed_actions: ["reply"] }));
        setup(adminKeys);
        expect(await screen.findByRole("heading", { name: /Balasan/ })).toBeTruthy();
        expect(vi.mocked(replies.list).mock.calls.map(([number]) => number)).toEqual([1087]);
    });

    it("shows the assignee and history details to the requester", async () => {
        const assignee = { id: "staff-1", name: "Nina" };
        vi.mocked(service.detail).mockResolvedValue(makeTicket({ assignee, priority: "high", target_at: createdAt, allowed_actions: [] }));
        vi.mocked(service.changes).mockResolvedValueOnce({
            items: [{ type: "assigned", version: 2, created_at: createdAt, actor: { name: "Dimas" },
                before: { assignee: null }, after: { assignee, priority: "high", target_at: createdAt.toISOString() } }],
            total: 1, page: 1, take: 20, query: { page: 1, take: 20 },
        });
        setup();
        expect(await screen.findByText("Ditugaskan ke Nina. Menunggu pekerjaan dimulai.")).toBeTruthy();
        expect(await screen.findByText("– → Nina")).toBeTruthy();
        expect(screen.queryByRole("button", { name: "Ubah" })).toBeNull();
    });

    // QA r2: the API compares the target by the millisecond, the screen shows the minute. A change inside one minute
    // read "Target 16 Des 2026, 10.00 → 16 Des 2026, 10.00".
    describe("history rows of a target change", () => {
        const row = (before: Record<string, unknown>, after: Record<string, unknown>) => ({
            items: [{ type: "reprioritized" as const, version: 3, created_at: createdAt, actor: { name: "Dimas" }, before, after }],
            total: 1, page: 1, take: 20, query: { page: 1, take: 20 },
        });

        it("shows the seconds when the two targets differ inside one minute", async () => {
            vi.mocked(service.detail).mockResolvedValue(makeTicket({ allowed_actions: [] }));
            vi.mocked(service.changes).mockResolvedValueOnce(row(
                { priority: "low", target_at: "2026-12-16T03:00:10.000Z" },
                { priority: "high", target_at: "2026-12-16T03:00:40.000Z" },
            ));
            setup();
            expect(await screen.findByText(/10\.00\.10 → .*10\.00\.40/)).toBeTruthy();
        });

        it("hides a target line whose two values are the same instant", async () => {
            vi.mocked(service.detail).mockResolvedValue(makeTicket({ allowed_actions: [] }));
            vi.mocked(service.changes).mockResolvedValueOnce(row(
                { priority: "low", target_at: "2026-12-16T03:00:00.000Z" },
                { priority: "high", target_at: "2026-12-16T03:00:00.000Z" },
            ));
            setup();
            expect(await screen.findByText("Rendah → Tinggi")).toBeTruthy();
            // The key facts of the page also have a "Target" label: look in the history section only.
            const history = screen.getByRole("heading", { name: "Riwayat" }).closest("section") as HTMLElement;
            expect(within(history).queryByText(/^Target/)).toBeNull();
        });

        it("renders no empty list when every line of a row is hidden", async () => {
            vi.mocked(service.detail).mockResolvedValue(makeTicket({ allowed_actions: [] }));
            vi.mocked(service.changes).mockResolvedValueOnce(row(
                { target_at: "2026-12-16T03:00:00.000Z" },
                { target_at: "2026-12-16T03:00:00.000Z" },
            ));
            setup();
            const history = (await screen.findByRole("heading", { name: "Riwayat" })).closest("section") as HTMLElement;
            await within(history).findByText("Prioritas dan target diubah");
            expect(history.querySelectorAll("ul")).toHaveLength(0);
        });

        it("keeps the minute format when the targets differ by a minute or more", async () => {
            vi.mocked(service.detail).mockResolvedValue(makeTicket({ allowed_actions: [] }));
            vi.mocked(service.changes).mockResolvedValueOnce(row(
                { priority: "low", target_at: "2026-12-16T03:00:00.000Z" },
                { priority: "high", target_at: "2026-12-17T03:00:00.000Z" },
            ));
            setup();
            const line = await screen.findByText(/16 Des 2026.* → .*17 Des 2026/);
            expect(line.textContent).not.toMatch(/\d{2}\.\d{2}\.\d{2}/);
        });
    });

    it("shows history and fallback values and honors the server action list", async () => {
        vi.mocked(service.detail).mockResolvedValue(makeTicket({ allowed_actions: [] }));
        setup();
        expect(await screen.findByText("TKT-1087")).toBeTruthy();
        expect(screen.getByText("Belum ditetapkan")).toBeTruthy();
        expect(screen.getByText("gudang")).toBeTruthy();
        expect(screen.getByText("Menunggu ditinjau tim IT.")).toBeTruthy();
        expect(await screen.findByText(/VPN lama → VPN gudang/)).toBeTruthy();
        expect(screen.queryByRole("button", { name: "Ubah" })).toBeNull();
        expect(screen.queryByRole("button", { name: "Batalkan Tiket" })).toBeNull();
    });

    it("ticket AC69, AC72: the detail shows the type label; a reclassified row shows both labels", async () => {
        vi.mocked(service.detail).mockResolvedValue(makeTicket({ type: "incident", allowed_actions: [] }));
        vi.mocked(service.changes).mockResolvedValueOnce({
            items: [{ type: "reclassified", version: 2, created_at: createdAt, actor: { name: "Dimas" },
                before: { type: "service", category: { id: category.id, name: "ERP" } }, after: { type: "procurement", category: { id: category.id, name: "ERP" } } }],
            total: 1, page: 1, take: 20, query: { page: 1, take: 20 },
        });
        setup();
        expect(await screen.findByText("Error Sistem")).toBeTruthy();
        expect(await screen.findByText(/Permintaan Perubahan → Pengadaan/)).toBeTruthy();
    });

    it("has one h1 that holds the ticket number and the title (DS-F06, ticket ui.md)", async () => {
        vi.mocked(service.detail).mockResolvedValue(makeTicket({ number: 1087, title: "VPN gudang" }));
        setup();
        const heading = await screen.findByRole("heading", { level: 1 });
        expect(heading.textContent?.replace(/\s+/g, " ").trim()).toBe("TKT-1087 VPN gudang");
        expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    });

    // AC19, AB9: React escapes text. This guards against raw HTML rendering of the title and description.
    it("renders a title and a description with markup as literal text", async () => {
        const markup = "<script>alert(1)</script><img src=x onerror=alert(2)>";
        vi.mocked(service.detail).mockResolvedValue(makeTicket({ title: markup, description: `Isi: ${markup}` }));
        setup();
        expect(await screen.findByRole("heading", { level: 1, name: `TKT-1087 ${markup}` })).toBeTruthy();
        expect(screen.getByText(`Isi: ${markup}`)).toBeTruthy();
        expect(document.body.querySelector("script, img[src='x']")).toBeNull();
    });

    it("shows one recoverable not-found state", async () => {
        vi.mocked(service.detail).mockRejectedValue(new ApiClientError(404, "Not found"));
        setup();
        expect(await screen.findByRole("heading", { name: "Tiket tidak ditemukan" })).toBeTruthy();
        expect(screen.getByRole("link", { name: "Tiket Saya" }).getAttribute("href")).toBe("/ticket");
    });

    it("shows an automatic history entry as Sistem", async () => {
        vi.mocked(service.detail).mockResolvedValue(makeTicket());
        vi.mocked(service.changes).mockResolvedValueOnce({
            items: [{ type: "priority_dropped", version: 2, created_at: createdAt, before: { priority: "high" },
                after: { priority: "medium" }, actor: null }],
            total: 1, page: 1, take: 20, query: { page: 1, take: 20 },
        });
        setup();
        expect(await screen.findByText("Sistem")).toBeTruthy();
        expect(screen.getByText("Prioritas turun otomatis")).toBeTruthy();
    });

    it("keeps an inactive current category and refreshes the detail after a stale edit", async () => {
        vi.mocked(service.detail).mockResolvedValueOnce(makeTicket({
            category: { ...category, is_active: false },
        })).mockResolvedValue(makeTicket({ title: "VPN berubah", version: 2, allowed_actions: [] }));
        vi.mocked(service.edit).mockRejectedValueOnce(new ApiClientError(409, "Stale"));
        const store = setup();
        fireEvent.click(await screen.findByRole("button", { name: "Ubah" }));
        const modal = within(await screen.findByRole("dialog", { name: "Ubah Tiket" }));
        expect(modal.getByRole("textbox", { name: /Judul/ })).toHaveProperty("value", "VPN gudang");
        expect(await modal.findByText("Jaringan (nonaktif)")).toBeTruthy();
        const submit = modal.getByRole("button", { name: "Simpan" });
        await waitFor(() => expect(submit).toHaveProperty("disabled", false));
        fireEvent.click(submit);
        expect(await screen.findByRole("heading", { level: 1, name: "TKT-1087 VPN berubah" })).toBeTruthy();
        expect(store.get(errorAtom)).toMatchObject({ message: "Tiket sudah berubah. Data dimuat ulang." });
    });

    it("can back out, then cancels using only the current version and hides actions", async () => {
        const current = makeTicket({ version: 2 });
        const cancelled = makeTicket({ status: "cancelled", allowed_actions: [], version: 3 });
        vi.mocked(service.detail).mockResolvedValueOnce(current).mockResolvedValue(cancelled);
        vi.mocked(service.cancel).mockResolvedValueOnce(cancelled);
        setup();
        const trigger = await screen.findByRole("button", { name: "Batalkan Tiket" });
        fireEvent.click(trigger);
        fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Kembali" }));
        await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
        expect(service.cancel).not.toHaveBeenCalled();
        fireEvent.click(trigger);
        fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Batalkan Tiket" }));
        expect(await screen.findByText("Tiket dibatalkan. Tidak ada tindakan lanjutan.")).toBeTruthy();
        expect(service.cancel).toHaveBeenCalledExactlyOnceWith(1087, { version: 2 });
        expect(screen.queryByRole("button", { name: "Ubah" })).toBeNull();
    });
});
