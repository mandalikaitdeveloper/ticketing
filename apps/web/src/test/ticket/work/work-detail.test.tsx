/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { Provider, createStore } from "jotai";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ResponseTicketReplyDTO } from "@ticketing/shared/ticket/reply/reply.schema";
import { ApiClientError } from "@/lib/api";
import { currentUserAtom } from "@/features/auth/auth.store";
import { TestTicketDetail, openTicketTab } from "../ticket-detail.fixture";
import * as replies from "@/features/ticket/reply/reply.service";
import * as service from "@/features/ticket/ticket.service";
import { PERMISSIONS } from "@/shared/permissions";
import { makeSession } from "@/test/auth/session.fixture";
import { createdAt, makeTicket, stubFormObservers } from "../ticket.fixture";

vi.mock("@tanstack/react-router", async (importOriginal) => ({
    ...await importOriginal<typeof import("@tanstack/react-router")>(),
    Link: ({ to, children }: { to: string; children: ReactNode }) => <a href={to}>{children}</a>,
}));
vi.mock("@/features/ticket/ticket.service", () => ({ detail: vi.fn(), changes: vi.fn(), edit: vi.fn(), cancel: vi.fn(), categories: vi.fn() }));
vi.mock("@/features/ticket/reply/reply.service", () => ({ list: vi.fn(), post: vi.fn() }));
vi.mock("@/features/ticket/work/work.service", () => ({
    start: vi.fn(), close: vi.fn(), closeWithoutResponse: vi.fn(), requestInfo: vi.fn(), resolve: vi.fn(), reopen: vi.fn(),
}));

const K = PERMISSIONS.ticketing;
const worker = [K.ticketReadAssigned, K.ticketWork, K.ticketReplyAssigned, K.ticketCloseAssigned];
const requester = [K.ticketReadOwn, K.ticketReplyOwn, K.ticketReopenOwn, K.ticketCreate];
const sari = { id: "s1", name: "Sari" };
const target = new Date("2027-01-18T03:00:00Z");

function reply(overrides: Partial<ResponseTicketReplyDTO>): ResponseTicketReplyDTO {
    return {
        id: "r1", sender: { name: "Sari" }, sender_role: "it_staff", kind: "reply", body: "Isi", created_at: createdAt,
        deleted_at: null, removable: false, attachments: [], ...overrides,
    };
}

function setThread(items: ResponseTicketReplyDTO[] = []) {
    vi.mocked(replies.list).mockResolvedValue({ items, total: items.length, page: 1, take: 20, query: { page: 1, take: 20 } });
}

beforeEach(() => {
    stubFormObservers();
    setThread();
    vi.mocked(service.changes).mockResolvedValue({ items: [], total: 0, page: 1, take: 20, query: { page: 1, take: 20 } });
});
afterEach(() => { cleanup(); vi.resetAllMocks(); vi.unstubAllGlobals(); });

function setup(permissions: string[]) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const store = createStore();
    store.set(currentUserAtom, makeSession({ permissions }));
    render(<Provider store={store}><QueryClientProvider client={client}>
        <TestTicketDetail number={1087} page={1} onHistoryPageChange={vi.fn()} />
    </QueryClientProvider></Provider>);
}
const show = (overrides: Parameters<typeof makeTicket>[0]) => vi.mocked(service.detail).mockResolvedValue(makeTicket(overrides));
const button = (name: string | RegExp) => screen.findByRole("button", { name });

describe("detail header actions for the worker (AC10, AC16, AC19, AC47)", () => {
    it("shows 'Mulai Proses' as the primary action of a new assigned ticket, the Antrean Saya link, and opens the start confirm", async () => {
        show({ status: "new", assignee: sari, allowed_actions: ["start", "reply"] });
        setup(worker);
        const start = await button("Mulai Proses");
        expect(screen.getByRole("link", { name: "Antrean Saya" })).toBeTruthy();
        expect(screen.getByText("Ditugaskan ke Sari. Menunggu pekerjaan dimulai.")).toBeTruthy();
        fireEvent.click(start);
        expect(await screen.findByText("Mulai proses TKT-1087?")).toBeTruthy();
    });

    it("shows 'Tandai Selesai' and 'Minta Info' for in_progress and opens their dialogs", async () => {
        show({ status: "in_progress", assignee: sari, allowed_actions: ["request_info", "resolve", "reply"] });
        setup(worker);
        expect(await button("Minta Info")).toBeTruthy();
        expect(screen.getByText("Sedang dikerjakan oleh Sari.")).toBeTruthy();
        fireEvent.click(screen.getByRole("button", { name: "Tandai Selesai" }));
        expect(await screen.findByRole("textbox", { name: /Solusi/ })).toBeTruthy();
        fireEvent.click(screen.getByRole("button", { name: "Batal" }));
        fireEvent.click(await button("Minta Info"));
        expect(await screen.findByRole("textbox", { name: /Pertanyaan/ })).toBeTruthy();
    });

    it("hides every work action whose key the person lacks, even when the answer lists it", async () => {
        show({ status: "in_progress", assignee: sari, allowed_actions: ["request_info", "resolve", "close"] });
        setup([K.ticketReadAssigned]);
        await screen.findByRole("heading", { level: 1, name: "TKT-1087 VPN gudang" });
        for (const name of ["Minta Info", "Tandai Selesai", "Tutup Tiket"]) expect(screen.queryByRole("button", { name })).toBeNull();
    });

    it("offers 'Tutup Tanpa Tanggapan' as a non-primary button, disabled with the moment while the server flag is false (S10 AC27)", async () => {
        show({ status: "waiting_requester", assignee: sari, allowed_actions: ["close_without_response", "reply"],
            no_response_close_open: false, no_response_close_at: target, priority_drop_at: target });
        setup(worker);
        const close = await button("Tutup Tanpa Tanggapan") as HTMLButtonElement;
        expect(close.disabled).toBe(true);
        expect(screen.getByText("Dapat ditutup mulai Senin, 18 Jan 2027, 10.00")).toBeTruthy();
        expect(screen.getByText("Menunggu jawaban pemohon.")).toBeTruthy();
        expect(screen.getByText("Tutup tanpa tanggapan mulai")).toBeTruthy();
        expect(screen.getByText("Prioritas turun pada")).toBeTruthy();
    });

    it("keeps the title, the status, and the page actions visible during scroll with a sticky header (DS-F06)", async () => {
        show({ status: "in_progress", assignee: sari, allowed_actions: ["resolve"] });
        setup(worker);
        const heading = await screen.findByRole("heading", { level: 1, name: "TKT-1087 VPN gudang" });
        const header = heading.closest("header") as HTMLElement;
        // Sticky from md up only: at 375 px the header is 216 px tall (27% of the screen). The offset equals the shell padding (md:p-6).
        const tokens = header.className.split(/\s+/);
        for (const token of ["md:sticky", "md:-top-6", "md:bg-background"]) expect(tokens).toContain(token);
        expect(tokens).not.toContain("sticky");
        expect(tokens).not.toContain("top-0");
    });

    it("keeps at most 5 facts in every key-fact group while it waits for the requester (DS-F03)", async () => {
        show({ status: "waiting_requester", assignee: sari, allowed_actions: ["reply"], no_response_close_at: target, priority_drop_at: target });
        setup(worker);
        await screen.findByRole("heading", { level: 1, name: "TKT-1087 VPN gudang" });
        for (const list of document.querySelectorAll("dl")) expect(list.querySelectorAll("dt").length).toBeLessThanOrEqual(5);
        const deadlines = screen.getByRole("heading", { level: 2, name: "Batas Waktu" }).parentElement as HTMLElement;
        expect(deadlines.textContent).toContain("Prioritas turun pada");
        expect(deadlines.textContent).toContain("Tutup tanpa tanggapan mulai");
    });

    it("enables 'Tutup Tanpa Tanggapan' when the flag is true and opens its dialog (S10 AC20)", async () => {
        show({ status: "waiting_requester", assignee: sari, allowed_actions: ["close_without_response"], no_response_close_open: true, no_response_close_at: target });
        setup(worker);
        const close = await button("Tutup Tanpa Tanggapan") as HTMLButtonElement;
        expect(close.disabled).toBe(false);
        fireEvent.click(close);
        expect(await screen.findByText("Tutup TKT-1087 tanpa tanggapan?")).toBeTruthy();
    });

    it("disables 'Tutup Tiket' before the grace period with its text, and shows 'Dapat ditutup mulai' (AC51, AC55)", async () => {
        show({ status: "resolved", assignee: sari, allowed_actions: ["close"], close_open: false, close_allowed_at: target, resolved_at: createdAt });
        setup(worker);
        const close = await button("Tutup Tiket") as HTMLButtonElement;
        expect(close.disabled).toBe(true);
        expect(screen.getByText("Dapat ditutup mulai Senin, 18 Jan 2027, 10.00")).toBeTruthy();
        expect(screen.getByText("Menunggu penutupan.")).toBeTruthy();
        expect(screen.getByText("Dapat ditutup mulai")).toBeTruthy();
    });

    it("enables 'Tutup Tiket' from close_open and ignores the browser clock (S10 AC34)", async () => {
        vi.useFakeTimers({ toFake: ["Date"] });
        vi.setSystemTime(new Date("2026-12-16T00:00:00Z"));
        try {
            show({ status: "resolved", assignee: sari, allowed_actions: ["close"], close_open: true, close_allowed_at: target });
            setup(worker);
            const close = await button("Tutup Tiket") as HTMLButtonElement;
            expect(close.disabled).toBe(false);
            fireEvent.click(close);
            expect(await screen.findByText("Tutup tiket TKT-1087?")).toBeTruthy();
        } finally {
            vi.useRealTimers();
        }
    });
});

describe("detail for the Requester (AC21, AC30, AC37)", () => {
    it("shows 'Masih Bermasalah' and the Solusi block, and opens the still broken dialog", async () => {
        show({ status: "resolved", assignee: sari, allowed_actions: ["reopen", "reply"],
            solution: { body: "Driver diperbarui.\n<b>Restart</b>", sender: { name: "Sari" }, created_at: createdAt } });
        setup(requester);
        expect(await screen.findByRole("heading", { name: "Solusi" })).toBeTruthy();
        expect(screen.getByText(/Driver diperbarui\./)).toBeTruthy();
        expect(screen.getByText(/<b>Restart<\/b>/)).toBeTruthy();
        expect(document.querySelector("b")).toBeNull();
        expect(screen.getByText("Periksa solusinya. Pilih Masih Bermasalah jika masalah belum selesai.")).toBeTruthy();
        expect(screen.getByRole("link", { name: "Tiket Saya" })).toBeTruthy();
        fireEvent.click(screen.getByRole("button", { name: "Masih Bermasalah" }));
        expect(await screen.findByRole("textbox", { name: /Penjelasan/ })).toBeTruthy();
        expect(screen.getByText("Tiket kembali ke Staf IT dengan status Diproses.")).toBeTruthy();
    });

    it("tells the Requester about the drop, shows 'Kirim Tanggapan' on the composer, and marks the question (AC16, AC30, AC37)", async () => {
        show({ status: "waiting_requester", assignee: sari, priority: "high", allowed_actions: ["reply"], priority_drop_at: target });
        setThread([
            reply({ id: "q1", kind: "question", body: "Versi Windows?" }),
            reply({ id: "p1", kind: "reply", body: "Terima kasih" }),
        ]);
        setup(requester);
        expect(await screen.findByText("IT membutuhkan jawaban Anda. Jika belum ada tanggapan sampai 18 Jan 2027, 10.00, prioritas tiket akan turun.")).toBeTruthy();
        await openTicketTab("Balasan");
        expect(await screen.findByRole("button", { name: "Kirim Tanggapan" })).toBeTruthy();
        const question = (await screen.findByText("Versi Windows?")).closest("li");
        expect(question?.className).toContain("border-l-4");
        expect(within(question!).getByText(/Pertanyaan/)).toBeTruthy();
        expect(screen.getByText("Terima kasih").closest("li")?.className).not.toContain("border-l-4");
    });

    it("shows 'Balas', not 'Kirim Tanggapan', to the IT worker on the same ticket (AC26)", async () => {
        show({ status: "waiting_requester", assignee: sari, allowed_actions: ["reply", "close_without_response"] });
        setup(worker);
        await openTicketTab("Balasan");
        expect(await screen.findByRole("button", { name: "Balas" })).toBeTruthy();
        expect(screen.queryByRole("button", { name: "Kirim Tanggapan" })).toBeNull();
    });

    it("decides the composer text for a person with both Requester and IT Staff keys by the viewer relation of the answer (AC95)", async () => {
        const dual = [...requester, K.ticketReadAssigned, K.ticketWork];
        show({ status: "waiting_requester", assignee: sari, viewer_relation: "pic", allowed_actions: ["reply", "close_without_response"] });
        setup(dual);
        await openTicketTab("Balasan");
        expect(await screen.findByRole("button", { name: "Balas" })).toBeTruthy();
        cleanup();
        show({ status: "waiting_requester", assignee: sari, viewer_relation: "requester", allowed_actions: ["reply"] });
        setup(dual);
        await openTicketTab("Balasan");
        expect(await screen.findByRole("button", { name: "Kirim Tanggapan" })).toBeTruthy();
    });

    it("AC95: a helper with both keys gets the IT view on waiting_requester: 'Balas', the Antrean Saya link, and no work button", async () => {
        const dual = [...requester, K.ticketReadAssigned, K.ticketWork, K.ticketReplyAssigned];
        show({ status: "waiting_requester", assignee: sari, helpers: [{ id: "a1", name: "Andi" }], viewer_relation: "helper", allowed_actions: ["reply"] });
        setup(dual);
        await openTicketTab("Balasan");
        expect(await screen.findByRole("button", { name: "Balas" })).toBeTruthy();
        expect(screen.queryByRole("button", { name: "Kirim Tanggapan" })).toBeNull();
        expect(screen.getByRole("link", { name: "Antrean Saya" })).toBeTruthy();
        expect(screen.queryByRole("link", { name: "Tiket Saya" })).toBeNull();
        for (const name of ["Mulai Proses", "Tandai Selesai", "Minta Info", "Tutup Tiket", "Tutup Tanpa Tanggapan"]) {
            expect(screen.queryByRole("button", { name })).toBeNull();
        }
    });

    it("makes the composer button not primary while the header holds the primary action (DS-B01, AC29)", async () => {
        show({ status: "in_progress", assignee: sari, allowed_actions: ["request_info", "resolve", "reply"] });
        setup(worker);
        await openTicketTab("Balasan");
        const composer = await screen.findByRole("button", { name: "Balas" });
        const resolve = screen.getByRole("button", { name: "Tandai Selesai" });
        expect(composer.className).toContain("border-border");
        expect(composer.className).not.toContain("bg-primary");
        expect(resolve.className).toContain("bg-primary");
    });

    it("shows the thread kind labels and never a delete control for IT items (AC37, AC40)", async () => {
        show({ status: "resolved", assignee: sari, allowed_actions: [] });
        setThread([
            reply({ id: "s1", kind: "solution", body: "Solusi" }),
            reply({ id: "e1", kind: "explanation", sender: { name: "Rina" }, sender_role: "requester", body: "Masih mati" }),
        ]);
        setup(requester);
        await openTicketTab("Balasan");
        expect(await screen.findByText(/Solusi$/, { selector: "span" })).toBeTruthy();
        expect(screen.getByText(/Penjelasan Masih Bermasalah/)).toBeTruthy();
        expect(screen.queryByRole("button", { name: "Hapus Balasan" })).toBeNull();
    });
});

describe("detail key facts and sections (AC46, AC56, S10 AC20, AC24)", () => {
    it("shows the mark, the first response, and 'Belum ada' when none", async () => {
        show({ status: "in_progress", assignee: sari, priority: "high", target_at: target, target_mark: "overdue", first_responded_at: createdAt, allowed_actions: [] });
        setup(worker);
        expect(await screen.findByText("Lewat target")).toBeTruthy();
        expect(screen.getByText("Respons pertama")).toBeTruthy();
        cleanup();
        show({ status: "in_progress", assignee: sari, first_responded_at: null, allowed_actions: [] });
        setup(worker);
        expect(await screen.findByText("Belum ada")).toBeTruthy();
    });

    it("shows the close reason as typed, with its note, and no waiting moments after the close (S10 AC20, AC24)", async () => {
        show({ status: "closed", assignee: sari, close_reason: "Tidak menjawab\n<script>x</script>", priority_drop_at: null, allowed_actions: [] });
        setup(requester);
        expect(await screen.findByRole("heading", { name: "Ditutup Tanpa Tanggapan" })).toBeTruthy();
        expect(screen.getByText(/<script>x<\/script>/)).toBeTruthy();
        expect(document.querySelector("script")).toBeNull();
        expect(screen.getByText("Tiket ditutup tanpa tanggapan. Tidak ada tindakan lanjutan.")).toBeTruthy();
        expect(screen.queryByText("Prioritas turun pada")).toBeNull();
    });

    it("shows no Solusi block and the plain close text for a closed ticket without a solution", async () => {
        show({ status: "closed", assignee: sari, solution: null, allowed_actions: [] });
        setup(requester);
        expect(await screen.findByText("Tiket ditutup. Tidak ada tindakan lanjutan.")).toBeTruthy();
        expect(screen.queryByRole("heading", { name: "Solusi" })).toBeNull();
    });
});

describe("detail for an IT Admin who also works the ticket (ui.md → Lainnya)", () => {
    const both = [...worker, K.ticketReadAll, K.ticketAssign, K.ticketReject, K.ticketReclassify];

    it("keeps the work action visible and folds the S5 actions into 'Lainnya'", async () => {
        show({ status: "in_progress", assignee: sari, allowed_actions: ["request_info", "resolve", "reassign", "change_priority", "reply"] });
        setup(both);
        expect(await button("Tandai Selesai")).toBeTruthy();
        expect(screen.queryByRole("button", { name: "Alihkan" })).toBeNull();
        expect(screen.getByRole("link", { name: "Penugasan Tiket" })).toBeTruthy();
        fireEvent.keyDown(screen.getByRole("button", { name: "Lainnya" }), { key: "Enter" });
        expect(await screen.findByRole("menuitem", { name: "Ubah Penugasan" })).toBeTruthy();
        expect(screen.queryByRole("menuitem", { name: "Alihkan" })).toBeNull();
    });

    it("offers one assignment editor when the admin can also replace the PIC", async () => {
        show({ status: "in_progress", assignee: sari, allowed_actions: ["reassign", "change_priority"] });
        setup(both);
        expect(await button("Ubah Penugasan")).toBeTruthy();
        expect(screen.queryByRole("button", { name: "Alihkan" })).toBeNull();
        expect(screen.queryByRole("button", { name: "Lainnya" })).toBeNull();
    });

    it("shows the S5 actions inline when the IT Admin has no work action", async () => {
        show({ status: "new", allowed_actions: ["assign", "reject"] });
        setup(both);
        expect(await button("Tugaskan")).toBeTruthy();
        expect(screen.queryByRole("button", { name: "Lainnya" })).toBeNull();
    });
});

describe("detail history (AC8, AC65, S10 AC20)", () => {
    it("shows the answer with the old and new target, the system drop, and the close reason", async () => {
        show({ status: "in_progress", assignee: sari, allowed_actions: [] });
        vi.mocked(service.changes).mockResolvedValue({
            items: [
                { type: "answered", version: 5, created_at: createdAt, actor: { name: "Rina" },
                    before: { status: "waiting_requester", target_at: "2027-01-14T11:00:00.000Z" },
                    after: { status: "in_progress", target_at: "2027-01-18T11:00:00.000Z" } },
                { type: "priority_dropped", version: 4, created_at: createdAt, actor: null,
                    before: { priority: "high" }, after: { priority: "medium", next_priority_drop_at: "2027-01-20T03:00:00.000Z" } },
                { type: "closed_no_response", version: 3, created_at: createdAt, actor: { name: "Sari" },
                    before: null, after: { status: "closed", reason: "Tidak menjawab" } },
            ],
            total: 3, page: 1, take: 20, query: { page: 1, take: 20 },
        });
        setup(worker);
        await openTicketTab("Riwayat");
        const rows = (await screen.findAllByRole("row")).slice(1);
        expect(within(rows[0]!).getByText("Informasi diterima")).toBeTruthy();
        expect(within(rows[0]!).getByText(/14 Jan 2027, 18\.00 → 18 Jan 2027, 18\.00/)).toBeTruthy();
        expect(within(rows[1]!).getByText("Prioritas turun otomatis")).toBeTruthy();
        expect(within(rows[1]!).getByText("Sistem")).toBeTruthy();
        expect(within(rows[1]!).getByText(/Tinggi → Sedang/)).toBeTruthy();
        expect(within(rows[2]!).getByText("Ditutup tanpa tanggapan")).toBeTruthy();
        expect(within(rows[2]!).getByText(/Tidak menjawab/)).toBeTruthy();
    });
});

describe("detail not-found state for the worker (AC7, AC8)", () => {
    it("points the assignee back to Antrean Saya", async () => {
        vi.mocked(service.detail).mockRejectedValue(new ApiClientError(404, "Not found", {}));
        setup(worker);
        expect(await screen.findByRole("heading", { name: "Tiket tidak ditemukan" })).toBeTruthy();
        expect(screen.getByText("Periksa nomor tiket atau kembali ke Antrean Saya.")).toBeTruthy();
        expect(screen.getByRole("link", { name: "Antrean Saya" })).toBeTruthy();
    });
});
