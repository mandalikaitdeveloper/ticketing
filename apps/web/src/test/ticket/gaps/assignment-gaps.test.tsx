/** @vitest-environment jsdom */
// Scope: these tests prove the FE half of AC21, AC40, AC43, AC51, and AC59: what the dialog blocks and sends, and what the detail and the
// history show for the answer. The service modules are mocked, so the API half (422 for a missing target, version +1, one history row per
// change) is backend-proven: docs/reviews/2026-12-16-ticket-assignment-be-security.md.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { Provider, createStore } from "jotai";
import type { ReactNode } from "react";
import type { ResponseTicketChangeDTO, ResponseTicketDTO } from "@ticketing/shared/ticket/ticket.schema";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { currentUserAtom } from "@/features/auth/auth.store";
import * as directory from "@/features/department/person/person.service";
import { AssignmentDialog } from "@/features/ticket/components/assignment/assignment-dialog";
import { TestTicketDetail, openTicketTab } from "../ticket-detail.fixture";
import * as service from "@/features/ticket/ticket.service";
import * as replies from "@/features/ticket/reply/reply.service";
import { PERMISSIONS } from "@/shared/permissions";
import { makeSession } from "@/test/auth/session.fixture";
import { createdAt, assignmentStore, makeTicket, stubFormObservers } from "../ticket.fixture";

vi.mock("@tanstack/react-router", async (importOriginal) => ({
    ...await importOriginal<typeof import("@tanstack/react-router")>(),
    Link: ({ to, children }: { to: string; children: ReactNode }) => <a href={to}>{children}</a>,
}));
vi.mock("@/features/ticket/ticket.service", () => ({
    detail: vi.fn(), changes: vi.fn(), assign: vi.fn(), reassign: vi.fn(), changePriority: vi.fn(), targetSuggestion: vi.fn(),
    categories: vi.fn(), list: vi.fn(), assignees: vi.fn(),
}));
vi.mock("@/features/ticket/reply/reply.service", () => ({ list: vi.fn() }));
vi.mock("@/features/department/person/person.service", () => ({ list: vi.fn() }));

const K = PERMISSIONS.ticketing;
const a1Keys = [K.ticketReadAll, K.ticketAssign, K.ticketReject, K.ticketReclassify, K.ticketReplyAll];
const staffId = "7fe500f9-e9fa-4e1a-8fa7-985bb6428df1";
const nina = { id: staffId, name: "Nina" };
// Monday 11 Jan 2027, 18:00 WIB and Wednesday 13 Jan 2027, 10:00 WIB.
const monday = new Date("2027-01-11T11:00:00Z");
const wednesday = new Date("2027-01-13T03:00:00Z");
const page = (items: ResponseTicketChangeDTO[]) => ({ items, total: items.length, page: 1, take: 20, query: { page: 1, take: 20 } });
const created: ResponseTicketChangeDTO = {
    type: "created", version: 1, created_at: createdAt, before: null, after: { status: "new" }, actor: { name: "Rina" },
};

beforeEach(() => {
    stubFormObservers();
    // Only Date is faked, so a target in Jan 2027 stays in the future and the async waits keep their real timers.
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-20T03:00:00Z"));
    vi.mocked(replies.list).mockResolvedValue({ items: [], total: 0, page: 1, take: 20, query: { page: 1, take: 20 } });
    vi.mocked(service.categories).mockResolvedValue({ items: [] });
    vi.mocked(service.assignees).mockResolvedValue({ items: [{ ...nina, open_tickets: 2 }] });
    vi.mocked(directory.list).mockResolvedValue({
        items: [{ ...nina, email: "nina@example.test", position: null, department: null, last_login_at: new Date(), open_tickets: 2 }],
        page: 1, take: 100, total: 1, query: { it_staff: true, page: 1, take: 100 },
    });
});
afterEach(() => { vi.useRealTimers(); vi.resetAllMocks(); vi.unstubAllGlobals(); });

function client() {
    return new QueryClient({ defaultOptions: { queries: { retry: false } } });
}

function setupDialog(ticket: ResponseTicketDTO) {
    render(<Provider store={assignmentStore()}><QueryClientProvider client={client()}>
        <AssignmentDialog action="assign" ticket={ticket} onClose={vi.fn()} />
    </QueryClientProvider></Provider>);
}

function setupDetail(permissions: string[]) {
    const store = createStore();
    if (permissions.length) store.set(currentUserAtom, makeSession({ permissions }));
    render(<Provider store={store}><QueryClientProvider client={client()}>
        <TestTicketDetail number={1087} page={1} onHistoryPageChange={vi.fn()} />
    </QueryClientProvider></Provider>);
}

async function chooseNina() {
    const staff = await screen.findByRole("combobox", { name: /PIC/ });
    await waitFor(() => expect(staff).toHaveProperty("disabled", false));
    fireEvent.click(staff);
    fireEvent.click(await screen.findByRole("option", { name: /Nina \(2 tiket terbuka\)/ }));
}

/** The detail and the history answer from one mutable state, like the API after a write. */
function serverState(initial: ResponseTicketDTO, rows: ResponseTicketChangeDTO[]) {
    const state = { ticket: initial, rows };
    vi.mocked(service.detail).mockImplementation(async () => state.ticket);
    vi.mocked(service.changes).mockImplementation(async () => page(state.rows));
    return state;
}

describe("ticket assignment gaps: assign dialog", () => {
    it("AC21: for a project ticket no target is suggested, and a send without a target is blocked", async () => {
        vi.mocked(service.targetSuggestion).mockResolvedValue({ priority: "high", hours: 8, start_at: new Date("2026-12-17T03:00:00Z"), suggested_at: null });
        setupDialog(makeTicket({ type: "project", version: 4, allowed_actions: ["assign"] }));
        expect(screen.getByText("Tiket proyek tidak punya usulan. Isi target sendiri.")).toBeTruthy();
        await chooseNina();
        fireEvent.click(screen.getByRole("radio", { name: "Tinggi" }));
        // The web asks no proposal for a type that has none (planned start N10); the finish stays open.
        expect(service.targetSuggestion).not.toHaveBeenCalled();
        expect(screen.queryByText("Memuat usulan target...")).toBeNull();
        expect(screen.getByRole("textbox", { name: /Jam selesai/ })).toHaveProperty("value", "");
        fireEvent.click(screen.getByRole("button", { name: "Tugaskan" }));
        expect(await screen.findByText("Tanggal selesai wajib diisi")).toBeTruthy();
        expect(screen.getByText("Jam selesai wajib diisi")).toBeTruthy();
        expect(service.assign).not.toHaveBeenCalled();
    });
});

describe("ticket assignment gaps: procurement (ticket BR40, AC71)", () => {
    it("shows the procurement helper and proposes no target", async () => {
        vi.mocked(service.targetSuggestion).mockResolvedValue({ priority: "high", hours: 8, start_at: new Date("2026-12-17T03:00:00Z"), suggested_at: null });
        setupDialog(makeTicket({ type: "procurement", version: 4, allowed_actions: ["assign"] }));
        expect(screen.getByText("Tiket pengadaan tidak punya usulan. Isi target sendiri.")).toBeTruthy();
        expect(screen.queryByText("Tiket proyek tidak punya usulan. Isi target sendiri.")).toBeNull();
    });
});

describe("ticket assignment gaps: edit priority dialog on the detail", () => {
    const openPriorityDialog = async () => {
        fireEvent.click(await screen.findByRole("button", { name: "Ubah Penugasan" }));
        return within(await screen.findByRole("dialog", { name: /Ubah Penugasan/ }));
    };

    it("AC40: changing priority and target together saves both, raises the version, and the history shows the old and the new values", async () => {
        const before = makeTicket({
            status: "in_progress", assignee: nina, priority: "high", target_at: monday, version: 5,
            allowed_actions: ["change_priority", "change_target", "reassign"],
        });
        const state = serverState(before, [created]);
        vi.mocked(service.targetSuggestion).mockResolvedValue({ priority: "low", hours: 72, start_at: new Date("2026-12-17T03:00:00Z"), suggested_at: wednesday });
        vi.mocked(service.changePriority).mockImplementation(async (_number, body) => {
            state.ticket = { ...before, priority: "low", target_at: wednesday, version: body.version + 1 };
            state.rows = [...state.rows, {
                type: "reprioritized", version: 6, created_at: createdAt, actor: { name: "Dimas" },
                before: { priority: "high", target_at: monday.toISOString() },
                after: { priority: "low", target_at: wednesday.toISOString() },
            }];
            return state.ticket;
        });
        setupDetail(a1Keys);
        const dialog = await openPriorityDialog();
        fireEvent.click(dialog.getByRole("radio", { name: "Rendah" }));
        // An edit opens with a manual finish (BR31): the proposal is only offered, and the person takes it.
        fireEvent.click(await dialog.findByRole("button", { name: "Gunakan usulan" }));
        expect(dialog.getByRole("textbox", { name: /Jam selesai/ })).toHaveProperty("value", "10:00");
        fireEvent.click(dialog.getByRole("button", { name: "Simpan" }));
        await waitFor(() => expect(service.changePriority).toHaveBeenCalledOnce());
        expect(service.changePriority).toHaveBeenCalledWith(1087, { priority: "low", target_at: "2027-01-13T10:00:00+07:00", version: 5 });
        await openTicketTab("Riwayat");
        const history = (await screen.findByRole("heading", { name: "Riwayat" })).closest("section") as HTMLElement;
        const row = (await within(history).findByText("Prioritas dan target diubah")).closest("tr") as HTMLElement;
        expect(within(row).getByText("Tinggi → Rendah")).toBeTruthy();
        expect(within(row).getByText(/11 Jan 2027, 18[.:]00 → 13 Jan 2027, 10[.:]00/)).toBeTruthy();
        expect(within(row).getByText("Dimas")).toBeTruthy();
    });

    it("AC43: changing only the priority of a new ticket with an assignee sends no reassign and the history holds old and new", async () => {
        const before = makeTicket({
            status: "new", assignee: nina, priority: "high", target_at: monday, version: 3,
            allowed_actions: ["change_priority", "change_target", "reassign"],
        });
        const state = serverState(before, [created]);
        // No new proposal: the target stays as it is.
        vi.mocked(service.targetSuggestion).mockResolvedValue({ priority: "low", hours: 72, start_at: new Date("2026-12-17T03:00:00Z"), suggested_at: null });
        vi.mocked(service.changePriority).mockImplementation(async (_number, body) => {
            state.ticket = { ...before, priority: "low", version: body.version + 1 };
            state.rows = [...state.rows, {
                type: "reprioritized", version: 4, created_at: createdAt, actor: { name: "Dimas" },
                before: { priority: "high" }, after: { priority: "low" },
            }];
            return state.ticket;
        });
        setupDetail(a1Keys);
        const dialog = await openPriorityDialog();
        fireEvent.click(dialog.getByRole("radio", { name: "Rendah" }));
        await waitFor(() => expect(service.targetSuggestion).toHaveBeenCalled());
        fireEvent.click(dialog.getByRole("button", { name: "Simpan" }));
        await waitFor(() => expect(service.changePriority).toHaveBeenCalledOnce());
        expect(service.changePriority).toHaveBeenCalledWith(1087, { priority: "low", version: 3 });
        expect(service.assign).not.toHaveBeenCalled();
        await openTicketTab("Riwayat");
        const history = (await screen.findByRole("heading", { name: "Riwayat" })).closest("section") as HTMLElement;
        const row = (await within(history).findByText("Tinggi → Rendah")).closest("tr") as HTMLElement;
        expect(within(row).getByText("Prioritas dan target diubah")).toBeTruthy();
        expect(within(row).getByText("Dimas")).toBeTruthy();
        // The dialog closed and the detail shows the new version's priority.
        await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    });
});

describe("ticket assignment gaps: history of an assignment", () => {
    it("AC51: after A1 assigns, one new history row names A1, the time, the staff, the priority, and the target", async () => {
        const before = makeTicket({ allowed_actions: ["assign", "reject"], version: 1 });
        const state = serverState(before, [created]);
        vi.mocked(service.targetSuggestion).mockResolvedValue({ priority: "high", hours: 8, start_at: new Date("2026-12-17T03:00:00Z"), suggested_at: monday });
        vi.mocked(service.assign).mockImplementation(async (_number, body) => {
            state.ticket = { ...before, status: "in_progress", assignee: nina, priority: "high", target_at: monday, version: body.version + 1 };
            state.rows = [...state.rows, {
                type: "assigned", version: 2, created_at: createdAt, actor: { name: "Dimas" },
                before: { assignee: null },
                after: { assignee: nina, priority: "high", target_at: monday.toISOString() },
            }];
            return state.ticket;
        });
        setupDetail(a1Keys);
        fireEvent.click(await screen.findByRole("button", { name: "Tugaskan" }));
        const dialog = within(await screen.findByRole("dialog", { name: /Tugaskan Tiket/ }));
        await chooseNina();
        fireEvent.click(dialog.getByRole("radio", { name: "Tinggi" }));
        await waitFor(() => expect(dialog.getByRole("textbox", { name: /Jam selesai/ })).toHaveProperty("value", "18:00"));
        fireEvent.click(dialog.getByRole("button", { name: "Tugaskan" }));
        await waitFor(() => expect(service.assign).toHaveBeenCalledOnce());
        await openTicketTab("Riwayat");
        const history = (await screen.findByRole("heading", { name: "Riwayat" })).closest("section") as HTMLElement;
        const row = (await within(history).findByText("Ditugaskan", { selector: "td span" })).closest("tr") as HTMLElement;
        const cells = within(row).getAllByRole("cell");
        expect(within(history).getAllByRole("row")).toHaveLength(3); // header + created + the one new row
        expect(cells[1]?.textContent).toBe("Dimas");
        expect(cells[2]?.textContent).toMatch(/16 Des 2026, 10[.:]00/);
        expect(within(row).getByText("– → Nina")).toBeTruthy();
        expect(within(row).getByText("– → Tinggi")).toBeTruthy();
        expect(within(row).getByText(/– → 11 Jan 2027, 18[.:]00/)).toBeTruthy();
    });
});

describe("ticket assignment gaps: the requester reads the assignment", () => {
    it("AC59: the detail shows Tinggi and 'Senin, 11 Jan 2027, 18.00', and Rina has no control to change them", async () => {
        serverState(makeTicket({ assignee: nina, status: "in_progress", priority: "high", target_at: monday, allowed_actions: [] }), [created]);
        setupDetail([K.ticketReadOwn]);
        expect(await screen.findByText("Tinggi")).toBeTruthy();
        expect(screen.getByText("Senin, 11 Jan 2027, 18.00")).toBeTruthy();
        for (const name of ["Ubah Penugasan", "Tugaskan", "Alihkan", "Ubah"]) {
            expect(screen.queryByRole("button", { name })).toBeNull();
        }
        expect(screen.queryByRole("link", { name: "Penugasan Tiket" })).toBeNull();
    });
});
