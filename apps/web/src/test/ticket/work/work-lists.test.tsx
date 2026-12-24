/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { Provider, createStore } from "jotai";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { QueryTicketAssignmentDTO, QueryTicketDTO, ResponseTicketAssignmentItemDTO } from "@ticketing/shared/ticket/ticket.schema";
import { currentUserAtom } from "@/features/auth/auth.store";
import { TicketList } from "@/features/ticket/components";
import { TicketAssignmentPage } from "@/features/ticket/components/queue";
import * as service from "@/features/ticket/ticket.service";
import * as directory from "@/features/department/person/person.service";
import { PERMISSIONS } from "@/shared/permissions";
import { makeSession } from "@/test/auth/session.fixture";
import { makeTicket, stubFormObservers } from "../ticket.fixture";

const router = vi.hoisted(() => ({ search: vi.fn(), navigate: vi.fn() }));
vi.mock("@tanstack/react-router", async (importOriginal) => ({
    ...await importOriginal<typeof import("@tanstack/react-router")>(),
    Link: ({ to, children }: { to: string; children: ReactNode }) => <a href={to}>{children}</a>,
    useSearch: router.search,
    useNavigate: () => router.navigate,
}));
vi.mock("@/features/ticket/ticket.service", () => ({ list: vi.fn(), assignments: vi.fn(), assignees: vi.fn() }));
vi.mock("@/features/department/person/person.service", () => ({ list: vi.fn() }));
vi.mock("@/features/ticket/work/work.service", () => ({ close: vi.fn(), closeWithoutResponse: vi.fn() }));

const K = PERMISSIONS.ticketing;
beforeEach(() => { stubFormObservers(); });
afterEach(() => { cleanup(); vi.resetAllMocks(); vi.unstubAllGlobals(); });

function render_(element: ReactNode, permissions: string[]) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const store = createStore();
    store.set(currentUserAtom, makeSession({ permissions }));
    render(<Provider store={store}><QueryClientProvider client={client}>{element}</QueryClientProvider></Provider>);
}

describe("Tiket Saya (AC59, AC68)", () => {
    const query: QueryTicketDTO = { page: 1, take: 20 };
    it("shows 'Perlu tanggapan Anda' on a waiting_requester row only, and the mark beside the target", async () => {
        router.search.mockReturnValue(query);
        vi.mocked(service.list).mockResolvedValue({ items: [
            makeTicket({ number: 1, title: "Menunggu", status: "waiting_requester", target_at: new Date("2027-01-18T03:00:00Z"), target_mark: null }),
            makeTicket({ number: 2, title: "Terlambat", status: "in_progress", target_at: new Date("2027-01-18T03:00:00Z"), target_mark: "overdue" }),
            makeTicket({ number: 3, title: "Selesai", status: "resolved", target_at: new Date("2027-01-18T03:00:00Z"), target_mark: "on_time" }),
        ], total: 3, page: 1, take: 20, query });
        render_(<TicketList />, [K.ticketReadOwn]);
        await screen.findAllByText("Menunggu");
        const rows = within(screen.getByRole("table")).getAllByRole("row").slice(1).filter((row) => !row.hasAttribute("data-pop-in-row"));
        expect(within(rows[0]!).getByText("Perlu tanggapan Anda")).toBeTruthy();
        expect(within(rows[1]!).queryByText("Perlu tanggapan Anda")).toBeNull();
        expect(within(rows[1]!).getByText("Lewat target")).toBeTruthy();
        expect(within(rows[2]!).getByText("Tepat waktu")).toBeTruthy();
        expect(within(rows[0]!).queryByText(/Lewat target|Tepat waktu/)).toBeNull();
    });
});

describe("Penugasan Tiket row menu and mark (AC48, AC55, AC57, D4, S10 AC35)", () => {
    const view: QueryTicketAssignmentDTO = { view: "assigned", page: 1, take: 20 };
    const item = (overrides: Partial<ResponseTicketAssignmentItemDTO>): ResponseTicketAssignmentItemDTO => ({
        ...makeTicket({ assignee: { id: "s1", name: "Sari" }, priority: "high", target_at: new Date("2027-01-18T03:00:00Z") }),
        ...overrides,
    });
    const adminKeys = [K.ticketReadAll, K.ticketAssign, K.ticketReject, K.ticketCloseAll];
    const openMenu = () => fireEvent.keyDown(screen.getAllByRole("button", { name: "Pilih aksi TKT-1087" })[0]!, { key: "Enter" });

    function setupQueue(items: ResponseTicketAssignmentItemDTO[], permissions = adminKeys) {
        router.search.mockReturnValue(view);
        vi.mocked(service.assignments).mockResolvedValue({ items, total: items.length, page: 1, take: 20, query: view });
        vi.mocked(directory.list).mockResolvedValue({ items: [], total: 0, page: 1, take: 100, query: { it_staff: true, page: 1, take: 100 } });
        // Without person:read the staff filter reads the assignment picker (GET /tickets/assignees).
        vi.mocked(service.assignees).mockResolvedValue({ items: [] });
        render_(<TicketAssignmentPage />, permissions);
    }

    it("shows the mark beside the target of an assigned row", async () => {
        setupQueue([item({ target_mark: "overdue", allowed_actions: [] })]);
        await screen.findAllByText("VPN gudang");
        expect(within(screen.getByRole("table")).getByText("Lewat target")).toBeTruthy();
    });

    it("adds 'Tutup Tiket' disabled with its text before the grace period, never 'Mulai Proses' (AC55, D4)", async () => {
        setupQueue([item({ status: "resolved", allowed_actions: ["reassign", "close"], close_open: false, close_allowed_at: new Date("2027-01-18T03:00:00Z") })]);
        await screen.findAllByText("VPN gudang");
        expect(screen.getAllByRole("button", { name: "Alihkan TKT-1087" })).toHaveLength(2);
        openMenu();
        const close = await screen.findByRole("menuitem", { name: /Tutup Tiket/ });
        expect(close.getAttribute("aria-disabled")).toBe("true");
        expect(within(close).getByText("Dapat ditutup mulai Senin, 18 Jan 2027, 10.00")).toBeTruthy();
        expect(screen.queryByRole("menuitem", { name: "Alihkan" })).toBeNull();
        expect(screen.queryByRole("menuitem", { name: "Mulai Proses" })).toBeNull();
    });

    it("opens the close confirm from an enabled item (AC48)", async () => {
        setupQueue([item({ status: "resolved", allowed_actions: ["close"], close_open: true })]);
        await screen.findAllByText("VPN gudang");
        openMenu();
        fireEvent.click(await screen.findByRole("menuitem", { name: "Tutup Tiket" }));
        expect(await screen.findByText("Tutup tiket TKT-1087?")).toBeTruthy();
    });

    it("opens the close-without-response dialog from its item (S10 AC21, AC35)", async () => {
        setupQueue([item({ status: "waiting_requester", allowed_actions: ["close_without_response"], no_response_close_open: true })]);
        await screen.findAllByText("VPN gudang");
        openMenu();
        fireEvent.click(await screen.findByRole("menuitem", { name: "Tutup Tanpa Tanggapan" }));
        expect(await screen.findByText("Tutup TKT-1087 tanpa tanggapan?")).toBeTruthy();
    });

    it("hides the close items for an IT Admin without a close key, and shows no menu when nothing is left", async () => {
        setupQueue([item({ status: "resolved", allowed_actions: ["close"], close_open: true })], [K.ticketReadAll, K.ticketAssign]);
        await screen.findAllByText("VPN gudang");
        expect(screen.queryByRole("button", { name: "Pilih aksi TKT-1087" })).toBeNull();
    });
});
