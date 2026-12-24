/** @vitest-environment jsdom */
// Scope: these tests prove the FE half of AC6, AC29, and AC37: the page keeps the order that the API sends, sends the reply with the version,
// shows the 409 message, and shows name, role, kind, and time per entry. The API half (order by the API, 200 and an unchanged status, 409
// on a resolved ticket) is backend-proven: docs/reviews/2026-12-16-ticket-work-close-be-security.md.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { Provider, createStore } from "jotai";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ResponseTicketReplyDTO } from "@ticketing/shared/ticket/reply/reply.schema";
import type { QueryTicketWorklistDTO } from "@ticketing/shared/ticket/work/work.schema";
import { currentUserAtom } from "@/features/auth/auth.store";
import { TestTicketDetail, openTicketTab } from "../ticket-detail.fixture";
import * as replies from "@/features/ticket/reply/reply.service";
import * as service from "@/features/ticket/ticket.service";
import { TicketWorklistPage } from "@/features/ticket/work/components/worklist";
import * as work from "@/features/ticket/work/work.service";
import { ApiClientError } from "@/lib/api";
import { PERMISSIONS } from "@/shared/permissions";
import { errorAtom } from "@/shared/store";
import { stubTableContainerWidth } from "@/test/components/table/table-container.fixture";
import { makeSession } from "@/test/auth/session.fixture";
import { createdAt, makeTicket, stubFormObservers } from "../ticket.fixture";
import { makeWorklistItem } from "../work/work.fixture";

const router = vi.hoisted(() => ({ search: vi.fn(), navigate: vi.fn() }));
vi.mock("@tanstack/react-router", async (importOriginal) => ({
    ...await importOriginal<typeof import("@tanstack/react-router")>(),
    useSearch: router.search,
    useNavigate: () => router.navigate,
    Link: ({ to, children }: { to: string; children: ReactNode }) => <a href={to}>{children}</a>,
}));
vi.mock("@/features/ticket/ticket.service", () => ({ detail: vi.fn(), changes: vi.fn(), edit: vi.fn(), cancel: vi.fn(), categories: vi.fn() }));
vi.mock("@/features/ticket/reply/reply.service", () => ({ list: vi.fn(), post: vi.fn() }));
vi.mock("@/features/ticket/work/work.service", () => ({
    worklist: vi.fn(), start: vi.fn(), close: vi.fn(), closeWithoutResponse: vi.fn(), requestInfo: vi.fn(), resolve: vi.fn(), reopen: vi.fn(),
}));

const K = PERMISSIONS.ticketing;
const requester = [K.ticketReadOwn, K.ticketReplyOwn, K.ticketReopenOwn, K.ticketCreate];
const worker = [K.ticketReadAssigned, K.ticketWork, K.ticketReplyAssigned, K.ticketCloseAssigned];
const admin = [K.ticketReadAll, K.ticketReplyAll, K.ticketCloseAll, K.ticketAssign];
const sari = { id: "s1", name: "Sari" };

beforeEach(() => {
    stubFormObservers();
    vi.mocked(service.changes).mockResolvedValue({ items: [], total: 0, page: 1, take: 20, query: { page: 1, take: 20 } });
});
afterEach(() => { cleanup(); vi.resetAllMocks(); vi.unstubAllGlobals(); });

function setupWorklist(query: Partial<QueryTicketWorklistDTO>, items: ReturnType<typeof makeWorklistItem>[]) {
    const full = { tab: "active", page: 1, take: 20, ...query } as QueryTicketWorklistDTO;
    router.search.mockReturnValue(full);
    vi.mocked(work.worklist).mockResolvedValue({ items, total: items.length, page: 1, take: 20, query: full });
    const store = createStore();
    store.set(currentUserAtom, makeSession({ permissions: [K.ticketReadAssigned, K.ticketWork, K.ticketCloseAssigned] }));
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<Provider store={store}><QueryClientProvider client={client}><TicketWorklistPage /></QueryClientProvider></Provider>);
}

function setupDetail(permissions: string[]) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const store = createStore();
    store.set(currentUserAtom, makeSession({ permissions }));
    render(<Provider store={store}><QueryClientProvider client={client}>
        <TestTicketDetail number={1087} page={1} onHistoryPageChange={vi.fn()} />
    </QueryClientProvider></Provider>);
    return store;
}

function reply(overrides: Partial<ResponseTicketReplyDTO>): ResponseTicketReplyDTO {
    return {
        id: "r1", sender: { name: "Rina" }, sender_role: "requester", kind: "reply", body: "Isi", created_at: createdAt,
        deleted_at: null, removable: false, attachments: [], ...overrides,
    };
}
const setThread = (items: ResponseTicketReplyDTO[]) =>
    vi.mocked(replies.list).mockResolvedValue({ items, total: items.length, page: 1, take: 20, query: { page: 1, take: 20 } });

describe("ticket work gaps: Antrean Saya", () => {
    it("AC6: Riwayat keeps the server order, T-9 closed on Tuesday above T-5 closed on Monday", async () => {
        const tuesday = new Date("2026-12-15T05:00:00Z");
        const monday = new Date("2026-12-14T05:00:00Z");
        stubTableContainerWidth(1200);
        setupWorklist({ tab: "history" }, [
            makeWorklistItem({ number: 9, title: "Tiket sembilan", status: "closed", allowed_actions: [], updated_at: tuesday }),
            makeWorklistItem({ number: 5, title: "Tiket lima", status: "closed", allowed_actions: [], updated_at: monday }),
        ]);
        await screen.findAllByText("Tiket sembilan");
        const rows = within(screen.getByRole("table")).getAllByRole("row").slice(1);
        expect(rows.map((row) => within(row).getByRole("link").textContent)).toEqual(["TKT-9Tiket sembilan", "TKT-5Tiket lima"]);
        expect(rows[0]!.textContent).toContain("15 Des 2026");
        expect(rows[1]!.textContent).toContain("14 Des 2026");
    });
});

describe("ticket work gaps: ticket detail", () => {
    it("AC29: Rina replies on an in_progress ticket, the post is sent and the status stays in_progress", async () => {
        vi.mocked(service.detail).mockResolvedValue(makeTicket({ status: "in_progress", assignee: sari, version: 4, allowed_actions: ["reply"] }));
        setThread([]);
        vi.mocked(replies.post).mockResolvedValue({ replayed: false } as never); // reason: only `replayed` is read
        setupDetail(requester);
        await screen.findByText("Diproses");
        await openTicketTab("Balasan");
        fireEvent.change(screen.getByRole("textbox", { name: /Balasan/ }), { target: { value: "Masih terputus." } });
        fireEvent.click(screen.getByRole("button", { name: "Balas" }));
        await waitFor(() => expect(replies.post).toHaveBeenCalledOnce());
        expect(vi.mocked(replies.post).mock.calls[0]![1]).toMatchObject({ body: "Masih terputus.", version: 4 });
        await waitFor(() => expect(vi.mocked(service.detail).mock.calls.length).toBeGreaterThan(1));
        expect(await screen.findByText("Diproses")).toBeTruthy();
        expect(screen.queryByText("Selesai")).toBeNull();
    });

    it("AC29: a reply on a resolved ticket is refused with 409, the message shows and the detail reloads", async () => {
        vi.mocked(service.detail).mockResolvedValue(makeTicket({ status: "resolved", assignee: sari, version: 5, allowed_actions: ["reply"] }));
        setThread([]);
        vi.mocked(replies.post).mockRejectedValue(new ApiClientError(409, "Conflict"));
        const store = setupDetail(requester);
        await openTicketTab("Balasan");
        await screen.findByRole("textbox", { name: /Balasan/ });
        fireEvent.change(screen.getByRole("textbox", { name: /Balasan/ }), { target: { value: "Masih mati." } });
        fireEvent.click(screen.getByRole("button", { name: "Balas" }));
        await waitFor(() => expect(store.get(errorAtom)).toMatchObject({ message: "Tiket sudah berubah. Data dimuat ulang." }));
        await waitFor(() => expect(vi.mocked(service.detail).mock.calls.length).toBeGreaterThan(1));
    });

    it("AC37: the thread of 5 entries shows kind, sender name, and role in time order to Rina, S1, and A1", async () => {
        // The API answers in time order (10.00, 10.05, 10.10, 10.15, 10.20 in Jakarta); the page keeps that order and shows each time.
        const at = (minute: number) => new Date(`2026-12-16T03:${String(minute).padStart(2, "0")}:00Z`);
        const entries = [
            reply({ id: "e1", sender: { name: "Rina" }, sender_role: "requester", kind: "reply", body: "Satu dari Rina", created_at: at(0) }),
            reply({ id: "e2", sender: { name: "Sari" }, sender_role: "it_staff", kind: "question", body: "Dua pertanyaan Sari", created_at: at(5) }),
            reply({ id: "e3", sender: { name: "Rina" }, sender_role: "requester", kind: "reply", body: "Tiga jawaban Rina", created_at: at(10) }),
            reply({ id: "e4", sender: { name: "Adi" }, sender_role: "it_admin", kind: "reply", body: "Empat dari Adi", created_at: at(15) }),
            reply({ id: "e5", sender: { name: "Sari" }, sender_role: "it_staff", kind: "solution", body: "Lima solusi Sari", created_at: at(20) }),
        ];
        const times = ["10.00", "10.05", "10.10", "10.15", "10.20"];
        const expected = [
            ["Satu dari Rina", "Rina", "Pemohon", "Balasan"],
            ["Dua pertanyaan Sari", "Sari", "Staf IT", "Pertanyaan"],
            ["Tiga jawaban Rina", "Rina", "Pemohon", "Balasan"],
            ["Empat dari Adi", "Adi", "Admin IT", "Balasan"],
            ["Lima solusi Sari", "Sari", "Staf IT", "Solusi"],
        ];
        for (const permissions of [requester, worker, admin]) {
            vi.mocked(service.detail).mockResolvedValue(makeTicket({ status: "resolved", assignee: sari, allowed_actions: [] }));
            setThread(entries);
            setupDetail(permissions);
            const thread = await openTicketTab("Balasan");
            await screen.findByText("Lima solusi Sari");
            const rows = within(thread).getAllByRole("listitem");
            expect(rows).toHaveLength(5);
            rows.forEach((row, index) => {
                const [body, name, role, kind] = expected[index]!;
                expect(row.textContent).toContain(body);
                expect(row.textContent).toContain(`${name} · ${role} · ${kind}`);
                expect(row.textContent).toContain(times[index]!);
            });
            cleanup();
        }
    });
});
