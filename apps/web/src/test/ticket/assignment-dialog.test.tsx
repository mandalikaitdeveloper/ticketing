/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Provider, createStore } from "jotai";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AssignmentDialog } from "@/features/ticket/components/assignment/assignment-dialog";
import * as service from "@/features/ticket/ticket.service";
import * as directory from "@/features/department/person/person.service";
import { ApiClientError } from "@/lib/api";
import { errorAtom } from "@/shared/store";
import { makeTicket, stubFormObservers } from "./ticket.fixture";

vi.mock("@/features/ticket/ticket.service", () => ({
    assign: vi.fn(), reassign: vi.fn(), changePriority: vi.fn(), targetSuggestion: vi.fn(),
}));
vi.mock("@/features/department/person/person.service", () => ({ list: vi.fn() }));

const staffId = "7fe500f9-e9fa-4e1a-8fa7-985bb6428df1";
const previousStaffId = "fb8f53d5-9069-4ee1-8f83-6771d185629a";
const target = new Date("2099-12-16T12:30:00Z");

beforeEach(() => {
    stubFormObservers();
    vi.mocked(directory.list).mockResolvedValue({
        items: [{
            id: staffId, name: "Nina", email: "nina@example.test", position: null,
            department: null, last_login_at: new Date(), open_tickets: 2,
        }, {
            id: previousStaffId, name: "Adi", email: "adi@example.test", position: null,
            department: null, last_login_at: new Date(), open_tickets: 4,
        }],
        page: 1, take: 100, total: 2, query: { it_staff: true, page: 1, take: 100 },
    });
});
afterEach(() => { vi.resetAllMocks(); vi.unstubAllGlobals(); });

function setup(action: "assign" | "reassign", ticket: ReturnType<typeof makeTicket>) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const store = createStore();
    const onClose = vi.fn();
    render(<Provider store={store}><QueryClientProvider client={client}>
        <AssignmentDialog action={action} ticket={ticket} onClose={onClose} />
    </QueryClientProvider></Provider>);
    return onClose;
}

async function chooseNina() {
    const staff = await screen.findByRole("combobox", { name: /Staf IT/ });
    await waitFor(() => expect(staff).toHaveProperty("disabled", false));
    fireEvent.click(staff);
    fireEvent.click(await screen.findByRole("option", { name: /Nina \(2 tiket terbuka\)/ }));
}

/** The submit button is disabled until the staff options load; click it once it is enabled. */
async function submitWhenReady(name: string) {
    const button = await screen.findByRole("button", { name });
    await waitFor(() => expect(button).toHaveProperty("disabled", false));
    fireEvent.click(button);
}

// QA r2 N5: an empty submit of "Tugaskan" showed only "Prioritas wajib dipilih". The staff rule was an object-level
// refine (Zod 4 skips it when a field has a type error), and the target was checked in `submit`, after the schema passed.
describe("assignment form: every required field shows its message on submit (N5)", () => {
    it("assign: an empty submit names Prioritas, Staf IT, Tanggal Target, and Jam Target, and sends nothing", async () => {
        setup("assign", makeTicket({ priority: null, assignee: null, target_at: null, allowed_actions: ["assign"] }));
        await submitWhenReady("Tugaskan");
        expect(await screen.findByText("Prioritas wajib dipilih")).toBeTruthy();
        expect(screen.getByText("Staf IT wajib dipilih")).toBeTruthy();
        expect(screen.getByText("Tanggal target wajib diisi")).toBeTruthy();
        expect(screen.getByText("Jam target wajib diisi")).toBeTruthy();
        expect(service.assign).not.toHaveBeenCalled();
    });

    it("assign: each message sits under its own field", async () => {
        setup("assign", makeTicket({ priority: null, assignee: null, target_at: null, allowed_actions: ["assign"] }));
        const staff = await screen.findByRole("combobox", { name: /Staf IT/ });
        await submitWhenReady("Tugaskan");
        const own =(message: string, field: HTMLElement) =>
            screen.getByText(message).closest("div.w-full, div.flex-col")?.contains(field) ?? false;
        expect(await screen.findByText("Staf IT wajib dipilih")).toBeTruthy();
        expect(own("Staf IT wajib dipilih", staff)).toBe(true);
        expect(own("Jam target wajib diisi", screen.getByRole("textbox", { name: /Jam Target/ }))).toBe(true);
    });

    it("reassign: a missing staff shows its message, and no target message because the target is optional there", async () => {
        setup("reassign", makeTicket({ priority: "high", assignee: { id: previousStaffId, name: "Adi" }, target_at: target, allowed_actions: ["reassign", "change_target"] }));
        await submitWhenReady("Alihkan");
        expect(await screen.findByText("Staf IT wajib dipilih")).toBeTruthy();
        expect(screen.queryByText("Tanggal target wajib diisi")).toBeNull();
        expect(screen.queryByText("Jam target wajib diisi")).toBeNull();
        expect(service.reassign).not.toHaveBeenCalled();
    });
});

describe("assignment form", () => {
    it("uses the API suggestion, permits a manual WIB time and submits the captured version once", async () => {
        vi.mocked(service.targetSuggestion).mockResolvedValueOnce({ priority: "high", hours: 8, start_at: new Date("2026-12-17T03:00:00Z"), suggested_at: target });
        vi.mocked(service.assign).mockResolvedValueOnce(makeTicket({ version: 8 }));
        const onClose = setup("assign", makeTicket({ version: 7, allowed_actions: ["assign"] }));
        await chooseNina();
        fireEvent.click(screen.getByRole("radio", { name: "Tinggi" }));
        const time = screen.getByRole("textbox", { name: /Jam Target/ });
        await waitFor(() => expect(time).toHaveProperty("value", "19:30"));
        fireEvent.change(time, { target: { value: "2005" } });
        expect(time).toHaveProperty("value", "20:05");
        const submit = screen.getByRole("button", { name: "Tugaskan" });
        fireEvent.click(submit);
        fireEvent.click(submit);
        await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
        expect(directory.list).toHaveBeenCalledWith({ it_staff: true, take: 100 });
        expect(service.targetSuggestion).toHaveBeenCalledExactlyOnceWith(1087, { priority: "high" });
        expect(service.assign).toHaveBeenCalledExactlyOnceWith(1087, {
            assignee_id: staffId, priority: "high", target_at: "2099-12-16T20:05:00+07:00", start_mode: "now", version: 7,
        });
    });

    it("reassigns with the version and staff only when the target is locked", async () => {
        const ticket = makeTicket({
            status: "waiting_requester", version: 7, priority: "high", target_at: target,
            assignee: { id: previousStaffId, name: "Adi" }, allowed_actions: ["reassign", "change_priority"],
        });
        vi.mocked(service.reassign).mockResolvedValueOnce({ ...ticket, version: 8 });
        const onClose = setup("reassign", ticket);
        expect(screen.getByRole("textbox", { name: /Jam Target/ })).toHaveProperty("disabled", true);
        expect(screen.getByText("Tanggal Target")).toBeTruthy(); // DS-W02: a field label uses title case
        const staff = await screen.findByRole("combobox", { name: /Staf IT/ });
        await waitFor(() => expect(staff).toHaveProperty("disabled", false));
        fireEvent.click(staff);
        expect(screen.queryByRole("option", { name: /Adi \(4 tiket terbuka\)/ })).toBeNull();
        fireEvent.click(await screen.findByRole("option", { name: /Nina \(2 tiket terbuka\)/ }));
        await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Alihkan" })); });
        expect(onClose).toHaveBeenCalledOnce();
        expect(service.reassign).toHaveBeenCalledExactlyOnceWith(1087, { assignee_id: staffId, version: 7 });
        expect(service.targetSuggestion).not.toHaveBeenCalled();
    });
});

describe("assignment form errors", () => {
    function setupFull(action: "assign" | "reassign", ticket: ReturnType<typeof makeTicket>) {
        const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
        const store = createStore();
        const onClose = vi.fn();
        const onMissing = vi.fn();
        render(<Provider store={store}><QueryClientProvider client={client}>
            <AssignmentDialog action={action} ticket={ticket} onClose={onClose} onMissing={onMissing} />
        </QueryClientProvider></Provider>);
        return { store, onClose, onMissing };
    }
    const lockedTicket = () => makeTicket({
        status: "waiting_requester", version: 7, priority: "high", target_at: target,
        assignee: { id: previousStaffId, name: "Adi" }, allowed_actions: ["reassign", "change_priority"],
    });

    it("maps a 422 on target_at to the target field and keeps the dialog open", async () => {
        vi.mocked(service.reassign).mockRejectedValueOnce(new ApiClientError(422, "Invalid", {
            details: [{ path: ["target_at"], message: "Target ditolak server" }],
        }));
        const { onClose } = setupFull("reassign", lockedTicket());
        await chooseNina();
        fireEvent.click(screen.getByRole("button", { name: "Alihkan" }));
        expect(await screen.findByText("Target ditolak server")).toBeTruthy();
        expect(onClose).not.toHaveBeenCalled();
    });

    it("shows the stale toast text and closes the dialog on a 409", async () => {
        vi.mocked(service.reassign).mockRejectedValueOnce(new ApiClientError(409, "Stale"));
        const { onClose, onMissing, store } = setupFull("reassign", lockedTicket());
        await chooseNina();
        fireEvent.click(screen.getByRole("button", { name: "Alihkan" }));
        await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
        expect(store.get(errorAtom)).toMatchObject({ message: "Tiket sudah berubah. Data dimuat ulang." });
        expect(onMissing).not.toHaveBeenCalled();
    });

    it("closes the dialog and calls onMissing on a 404", async () => {
        vi.mocked(service.reassign).mockRejectedValueOnce(new ApiClientError(404, "Gone"));
        const { onClose, onMissing } = setupFull("reassign", lockedTicket());
        await chooseNina();
        fireEvent.click(screen.getByRole("button", { name: "Alihkan" }));
        await waitFor(() => expect(onMissing).toHaveBeenCalledOnce());
        expect(onClose).toHaveBeenCalledOnce();
    });

    it("asks for a manual target when the target proposal fails", async () => {
        vi.mocked(service.targetSuggestion).mockRejectedValueOnce(new ApiClientError(500, "Boom"));
        const { onClose } = setupFull("assign", makeTicket({ version: 7, allowed_actions: ["assign"] }));
        fireEvent.click(screen.getByRole("radio", { name: "Tinggi" }));
        expect((await screen.findByRole("alert")).textContent).toBe("Usulan tidak dapat dimuat. Isi target sendiri.");
        expect(onClose).not.toHaveBeenCalled();
    });
});

describe("assignment form: staff options with a shared name (E2)", () => {
    it("adds the email to the options of two staff with one name and keeps a unique name as it is", async () => {
        const person = (id: string, name: string, email: string, open_tickets: number) => ({
            id, name, email, position: null, department: null, last_login_at: new Date(), open_tickets,
        });
        vi.mocked(directory.list).mockResolvedValue({
            items: [person(staffId, "Staf Satu", "staf1@example.test", 0), person(previousStaffId, "Staf Satu", "staf2@example.test", 3),
                person("0d3c8a54-3b7e-4d7e-9a43-6f6d6a2c1b10", "Adi", "adi@example.test", 1)],
            page: 1, take: 100, total: 3, query: { it_staff: true, page: 1, take: 100 },
        });
        setup("assign", makeTicket({ assignee: null }));
        const staff = await screen.findByRole("combobox", { name: /Staf IT/ });
        await waitFor(() => expect(staff).toHaveProperty("disabled", false));
        fireEvent.click(staff);
        const labels = (await screen.findAllByRole("option")).map((option) => option.textContent);
        expect(labels).toEqual([
            "Staf Satu · staf1@example.test (0 tiket terbuka)",
            "Staf Satu · staf2@example.test (3 tiket terbuka)",
            "Adi (1 tiket terbuka)",
        ]);
    });
});
