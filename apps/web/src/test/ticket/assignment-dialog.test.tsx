/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Component, type ReactNode } from "react";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { Provider } from "jotai";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AssignmentDialog } from "@/features/ticket/components/assignment/assignment-dialog";
import { personQueries } from "@/features/department/person/person.queries";
import * as service from "@/features/ticket/ticket.service";
import * as directory from "@/features/department/person/person.service";
import { ApiClientError } from "@/lib/api";
import { errorAtom } from "@/shared/store";
import { assignmentStore, makeTicket, stubFormObservers } from "./ticket.fixture";

vi.mock("@/features/ticket/ticket.service", () => ({
    assign: vi.fn(), reassign: vi.fn(), changePriority: vi.fn(), targetSuggestion: vi.fn(),
}));
vi.mock("@/features/department/person/person.service", () => ({ list: vi.fn() }));

const staffId = "7fe500f9-e9fa-4e1a-8fa7-985bb6428df1";
const previousStaffId = "fb8f53d5-9069-4ee1-8f83-6771d185629a";
const citraId = "22222222-2222-4222-8222-222222222222";
const dewiId = "33333333-3333-4333-8333-333333333333";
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
        }, {
            id: citraId, name: "Citra", email: "citra@example.test", position: null,
            department: null, last_login_at: new Date(), open_tickets: 1,
        }, {
            id: dewiId, name: "Dewi", email: "dewi@example.test", position: null,
            department: null, last_login_at: new Date(), open_tickets: 0,
        }],
        page: 1, take: 100, total: 4, query: { it_staff: true, page: 1, take: 100 },
    });
});
afterEach(() => { vi.resetAllMocks(); vi.unstubAllGlobals(); });

function setup(
    action: "assign" | "reassign" | "change_priority",
    ticket: ReturnType<typeof makeTicket>,
    client = new QueryClient({ defaultOptions: { queries: { retry: false } } }),
) {
    const store = assignmentStore();
    const onClose = vi.fn();
    render(<Provider store={store}><QueryClientProvider client={client}>
        <AssignmentDialog action={action} ticket={ticket} onClose={onClose} />
    </QueryClientProvider></Provider>);
    return onClose;
}

describe("assignment dialog initial focus (AC15)", () => {
    it.each([false, true])("handles the pending PIC field with user focus moved: %s", async (moveFocus) => {
        const original = vi.mocked(directory.list).getMockImplementation()!;
        const pending = Promise.withResolvers<Awaited<ReturnType<typeof directory.list>>>();
        vi.mocked(directory.list).mockReturnValueOnce(pending.promise);

        setup("assign", makeTicket());
        const dialog = screen.getByRole("dialog");
        const pic = within(dialog).getByRole("combobox", { name: /PIC/ });
        await waitFor(() => expect(document.activeElement).toBe(dialog));
        expect(pic).toHaveProperty("disabled", true);
        const medium = within(dialog).getByRole("radio", { name: "Sedang" });
        if (moveFocus) act(() => medium.focus());

        pending.resolve(await original({ it_staff: true, take: 100 }));
        await waitFor(() => expect(pic).toHaveProperty("disabled", false));
        await waitFor(() => expect(document.activeElement).toBe(moveFocus ? medium : pic));
    });

    it("keeps focus on the dialog background after a failed submit with cached staff", async () => {
        const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
        await client.prefetchQuery(personQueries.staff(true));
        const response = Promise.withResolvers<never>();
        vi.mocked(service.reassign).mockReturnValueOnce(response.promise);
        const onClose = setup("reassign", makeTicket({
            status: "waiting_requester", priority: "high", target_at: target,
            assignee: { id: previousStaffId, name: "Adi" }, allowed_actions: ["reassign", "change_priority"],
        }), client);
        const dialog = screen.getByRole("dialog");
        const pic = within(dialog).getByRole("combobox", { name: /PIC/ });
        expect(pic).toHaveProperty("disabled", false);
        await waitFor(() => expect(document.activeElement).toBe(pic));
        await chooseNina();

        fireEvent.click(within(dialog).getByRole("button", { name: "Alihkan" }));
        await waitFor(() => expect(service.reassign).toHaveBeenCalledOnce());
        expect(pic).toHaveProperty("disabled", true);
        fireEvent.click(dialog);
        act(() => dialog.focus());
        expect(document.activeElement).toBe(dialog);
        response.reject(new ApiClientError(422, "Invalid", {
            details: [{ path: ["target_at"], message: "Target ditolak server" }],
        }));

        expect(await within(dialog).findByText("Target ditolak server")).toBeTruthy();
        await waitFor(() => expect(pic).toHaveProperty("disabled", false));
        expect(document.activeElement).toBe(dialog);
        expect(onClose).not.toHaveBeenCalled();
    });

    it("keeps the default first focus when the form has no PIC", async () => {
        setup("change_priority", makeTicket({ priority: "high", allowed_actions: ["change_priority"] }));
        expect(screen.queryByRole("combobox", { name: /PIC/ })).toBeNull();
        await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("radio", { name: "Tinggi" })));
    });

    it("keeps PIC disabled when the directory fails", async () => {
        vi.mocked(directory.list).mockRejectedValueOnce(new ApiClientError(500, "Staff unavailable"));
        setup("assign", makeTicket());
        expect(await screen.findByText("Staf IT tidak dapat dimuat.")).toBeTruthy();
        expect(screen.getByRole("combobox", { name: /PIC/ })).toHaveProperty("disabled", true);
        expect(document.activeElement).toBe(screen.getByRole("dialog"));
    });
});

async function chooseNina() {
    const staff = await screen.findByRole("combobox", { name: /PIC/ });
    await waitFor(() => expect(staff).toHaveProperty("disabled", false));
    fireEvent.click(staff);
    fireEvent.click(await screen.findByRole("option", { name: /Nina \(2 tiket terbuka\)/ }));
}

/** The remove control of a helper chip is locked while the staff list loads (F3); click it once it is unlocked. */
async function removeHelper(name: RegExp | string) {
    const remove = await screen.findByRole("button", { name });
    await waitFor(() => expect(remove).toHaveProperty("disabled", false));
    fireEvent.click(remove);
}

/** The submit button is disabled until the staff options load; click it once it is enabled. */
async function submitWhenReady(name: string) {
    const button = await screen.findByRole("button", { name });
    await waitFor(() => expect(button).toHaveProperty("disabled", false));
    fireEvent.click(button);
}

it("explains why the current PIC cannot replace themselves and refreshes options without submitting", async () => {
    vi.mocked(directory.list).mockResolvedValueOnce({
        items: [{
            id: previousStaffId, name: "Adi", email: "adi@example.test", position: null,
            department: null, last_login_at: new Date(), open_tickets: 4,
        }],
        page: 1, take: 100, total: 1, query: { it_staff: true, page: 1, take: 100 },
    });
    const onClose = setup("reassign", makeTicket({
        assignee: { id: previousStaffId, name: "Adi" }, allowed_actions: ["reassign"], priority: "high",
    }));
    const message = await screen.findByText("Belum ada staf IT lain yang bisa menggantikan PIC saat ini.");
    const submit = screen.getByRole("button", { name: "Alihkan" });
    expect(submit).toHaveProperty("disabled", true);
    fireEvent.click(screen.getByRole("button", { name: "Muat Ulang Staf IT" }));
    await chooseNina();
    expect(message.isConnected).toBe(false);
    expect(submit).toHaveProperty("disabled", false);
    expect(directory.list).toHaveBeenCalledTimes(2);
    expect(service.reassign).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
});

// QA r2 N5: an empty submit of "Tugaskan" showed only "Prioritas wajib dipilih". The staff rule was an object-level
// refine (Zod 4 skips it when a field has a type error), and the target was checked in `submit`, after the schema passed.
describe("assignment form: every required field shows its message on submit (N5)", () => {
    it("assign: an empty submit names Prioritas, Staf IT, Tanggal Selesai, and Jam Selesai, and sends nothing", async () => {
        setup("assign", makeTicket({ priority: null, assignee: null, target_at: null, allowed_actions: ["assign"] }));
        await submitWhenReady("Tugaskan");
        expect(await screen.findByText("Prioritas wajib dipilih")).toBeTruthy();
        expect(screen.getByText("Staf IT wajib dipilih")).toBeTruthy();
        expect(screen.getByText("Tanggal selesai wajib diisi")).toBeTruthy();
        expect(screen.getByText("Jam selesai wajib diisi")).toBeTruthy();
        expect(service.assign).not.toHaveBeenCalled();
    });

    it("assign: each message sits under its own field", async () => {
        setup("assign", makeTicket({ priority: null, assignee: null, target_at: null, allowed_actions: ["assign"] }));
        const staff = await screen.findByRole("combobox", { name: /PIC/ });
        await submitWhenReady("Tugaskan");
        const own =(message: string, field: HTMLElement) =>
            screen.getByText(message).closest("div.w-full, div.flex-col")?.contains(field) ?? false;
        expect(await screen.findByText("Staf IT wajib dipilih")).toBeTruthy();
        expect(own("Staf IT wajib dipilih", staff)).toBe(true);
        expect(own("Jam selesai wajib diisi", screen.getByRole("textbox", { name: /Jam selesai/ }))).toBe(true);
    });

    it("reassign: a missing staff shows its message, and no target message because the target is optional there", async () => {
        setup("reassign", makeTicket({ priority: "high", assignee: { id: previousStaffId, name: "Adi" }, target_at: target, allowed_actions: ["reassign", "change_target"] }));
        await submitWhenReady("Alihkan");
        expect(await screen.findByText("Staf IT wajib dipilih")).toBeTruthy();
        expect(screen.queryByText("Tanggal selesai wajib diisi")).toBeNull();
        expect(screen.queryByText("Jam selesai wajib diisi")).toBeNull();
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
        const time = screen.getByRole("textbox", { name: /Jam selesai/ });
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
        expect(screen.getByRole("textbox", { name: /Jam selesai/ })).toHaveProperty("disabled", true);
        expect(screen.getByText("Tanggal selesai")).toBeTruthy(); // DS-W02: a field label uses sentence case
        const staff = await screen.findByRole("combobox", { name: /PIC/ });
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

// Planned start (ADR 0024, N10). Only Date is faked: Sunday 20 Dec 2026, 10.00 WIB. Monday 28 Dec 2026 is a free day in the calendar grid.
describe("assignment form: planned start and finish", () => {
    const NOW = new Date("2026-12-20T03:00:00Z");
    const start28 = new Date("2026-12-28T06:00:00Z"); // 13.00 WIB
    const finish28 = new Date("2026-12-28T09:00:00Z"); // 16.00 WIB
    const answer = (suggested_at: Date | null, start_at: Date = NOW) => ({ priority: "high" as const, hours: 8, start_at, suggested_at });
    const orderMessage = "Target selesai harus setelah target mulai.";
    const assigned = { id: previousStaffId, name: "Adi" };

    beforeEach(() => {
        vi.useFakeTimers({ toFake: ["Date"] });
        vi.setSystemTime(NOW);
    });
    afterEach(() => vi.useRealTimers());

    function deferred<T>() {
        let resolve!: (value: T) => void;
        let reject!: (error: unknown) => void;
        const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej; });
        return { promise, resolve, reject };
    }

    async function pickDate(label: string, day: string) {
        fireEvent.click(screen.getByRole("button", { name: label }));
        const cell = (await screen.findAllByRole("gridcell")).find((candidate) => candidate.textContent === day);
        fireEvent.click(within(cell as HTMLElement).getByRole("button"));
    }

    const time = (label: RegExp) => screen.getByRole("textbox", { name: label });
    const typeTime = (label: RegExp, digits: string) => fireEvent.change(time(label), { target: { value: digits } });
    const editTicket = (overrides: Partial<ReturnType<typeof makeTicket>> = {}) => makeTicket({
        status: "new", assignee: assigned, priority: "high", planned_start_at: start28, target_at: finish28, version: 5,
        allowed_actions: ["reassign", "change_priority", "change_target", "change_start"], ...overrides,
    });
    function setupEdit(action: "reassign" | "change_priority", ticket: ReturnType<typeof makeTicket>) {
        const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
        const onClose = vi.fn();
        render(<Provider store={assignmentStore()}><QueryClientProvider client={client}>
            <AssignmentDialog action={action} ticket={ticket} onClose={onClose} />
        </QueryClientProvider></Provider>);
        return onClose;
    }

    it("AC77, AC79: Mulai sekarang hides the start inputs, Jadwalkan shows them, and neither starts work", () => {
        setup("assign", makeTicket({ allowed_actions: ["assign"] }));
        expect(screen.getByText("Target mulai (WIB)")).toBeTruthy();
        expect(screen.getByRole("radio", { name: "Mulai sekarang" }).getAttribute("aria-checked")).toBe("true");
        expect(screen.getByText("Pekerjaan dimulai saat staf memilih Mulai Proses.")).toBeTruthy();
        expect(screen.queryByRole("button", { name: "Tanggal mulai" })).toBeNull();
        expect(screen.queryByRole("textbox", { name: /Jam mulai/ })).toBeNull();
        fireEvent.click(screen.getByRole("radio", { name: "Jadwalkan" }));
        expect(screen.getByRole("button", { name: "Tanggal mulai" })).toBeTruthy();
        expect(time(/Jam mulai/)).toBeTruthy();
        fireEvent.click(screen.getByRole("radio", { name: "Mulai sekarang" }));
        expect(screen.queryByRole("textbox", { name: /Jam mulai/ })).toBeNull();
    });

    it.each([
        ["project", "Tiket proyek tidak punya usulan. Isi target sendiri."],
        ["procurement", "Tiket pengadaan tidak punya usulan. Isi target sendiri."],
    ] as const)("a %s ticket shows its manual-target help and asks no proposal", (type, help) => {
        setup("assign", makeTicket({ type, allowed_actions: ["assign"] }));
        fireEvent.click(screen.getByRole("radio", { name: "Tinggi" }));
        expect(screen.getByText(help)).toBeTruthy();
        expect(service.targetSuggestion).not.toHaveBeenCalled();
    });

    it("an edit dialog without change_start shows the start read-only and sends no start", async () => {
        const ticket = editTicket({ status: "in_progress", allowed_actions: ["reassign", "change_priority", "change_target"] });
        vi.mocked(service.reassign).mockResolvedValueOnce({ ...ticket, version: 6 });
        const onClose = setupEdit("reassign", ticket);
        expect(screen.getByText("Target mulai (WIB)")).toBeTruthy();
        expect(screen.getByText("Senin, 28 Des 2026, 13.00")).toBeTruthy();
        expect(screen.queryByRole("radio", { name: "Jadwalkan" })).toBeNull();
        expect(screen.queryByRole("button", { name: "Tanggal mulai" })).toBeNull();
        await chooseNina();
        await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Alihkan" })); });
        expect(onClose).toHaveBeenCalledOnce();
        expect(service.reassign).toHaveBeenCalledExactlyOnceWith(1087, { assignee_id: staffId, version: 5 });
    });

    it("AC91: a read-only start of an older ticket reads Belum ditetapkan", () => {
        setupEdit("change_priority", editTicket({ status: "in_progress", planned_start_at: null, allowed_actions: ["change_priority", "change_target"] }));
        expect(screen.getByText("Belum ditetapkan")).toBeTruthy();
    });

    it("an edit dialog with change_start opens on Jadwalkan with the stored start", () => {
        setupEdit("change_priority", editTicket());
        expect(screen.getByRole("radio", { name: "Jadwalkan" }).getAttribute("aria-checked")).toBe("true");
        expect(time(/Jam mulai/)).toHaveProperty("value", "13:00");
        expect(time(/Jam selesai/)).toHaveProperty("value", "16:00");
    });

    it("a legacy reassign without a start sends the staff only, and an unrelated edit never asks for a start", async () => {
        const ticket = editTicket({ planned_start_at: null });
        vi.mocked(service.reassign).mockResolvedValueOnce({ ...ticket, version: 6 });
        const onClose = setupEdit("reassign", ticket);
        expect(time(/Jam mulai/)).toHaveProperty("value", "");
        await chooseNina();
        await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Alihkan" })); });
        expect(onClose).toHaveBeenCalledOnce();
        expect(service.reassign).toHaveBeenCalledExactlyOnceWith(1087, { assignee_id: staffId, version: 5 });
    });

    it("AC88: a manual finish of 16.00 stays when the start moves to 17.00, the dialog flags it, and a late proposal never replaces it", async () => {
        const late = deferred<ReturnType<typeof answer>>();
        vi.mocked(service.targetSuggestion).mockReturnValueOnce(late.promise);
        setupEdit("change_priority", editTicket());
        typeTime(/Jam mulai/, "1700");
        expect(await screen.findByText(orderMessage)).toBeTruthy();
        expect(time(/Jam selesai/)).toHaveProperty("value", "16:00");
        expect(service.targetSuggestion).toHaveBeenCalledExactlyOnceWith(1087, { priority: "high", start_at: "2026-12-28T17:00:00+07:00" });
        await act(async () => { late.resolve(answer(new Date("2026-12-29T03:00:00Z"), new Date("2026-12-28T10:00:00Z"))); });
        expect(time(/Jam selesai/)).toHaveProperty("value", "16:00");
        expect(await screen.findByText(/Usulan: .*29 Des 2026, 10[.:]00/)).toBeTruthy();
        fireEvent.click(screen.getByRole("button", { name: "Simpan" }));
        await act(async () => { await Promise.resolve(); });
        expect(service.changePriority).not.toHaveBeenCalled();
    });

    it("an edit opens with a manual finish: Gunakan usulan applies the proposal and switches to automatic", async () => {
        vi.mocked(service.targetSuggestion)
            .mockResolvedValueOnce({ ...answer(new Date("2026-12-29T03:00:00Z"), start28), priority: "low" })
            .mockResolvedValueOnce({ ...answer(new Date("2026-12-30T07:00:00Z"), start28), priority: "medium" });
        setupEdit("change_priority", editTicket());
        fireEvent.click(screen.getByRole("radio", { name: "Rendah" }));
        expect(await screen.findByText(/Usulan: .*29 Des 2026, 10[.:]00/)).toBeTruthy();
        expect(time(/Jam selesai/)).toHaveProperty("value", "16:00");
        fireEvent.click(screen.getByRole("button", { name: "Gunakan usulan" }));
        expect(time(/Jam selesai/)).toHaveProperty("value", "10:00");
        expect(screen.queryByText(/Usulan: /)).toBeNull();
        // The source is automatic now: the next proposal replaces the finish without a click.
        fireEvent.click(screen.getByRole("radio", { name: "Sedang" }));
        await waitFor(() => expect(time(/Jam selesai/)).toHaveProperty("value", "14:00"));
    });

    it("a late proposal does not replace a finish that the person typed", async () => {
        const pending = deferred<ReturnType<typeof answer>>();
        vi.mocked(service.targetSuggestion).mockReturnValueOnce(pending.promise);
        setup("assign", makeTicket({ allowed_actions: ["assign"] }));
        fireEvent.click(screen.getByRole("radio", { name: "Tinggi" }));
        expect(await screen.findByText("Memuat usulan target...")).toBeTruthy();
        typeTime(/Jam selesai/, "2005");
        await act(async () => { pending.resolve(answer(new Date("2026-12-29T03:00:00Z"))); });
        expect(time(/Jam selesai/)).toHaveProperty("value", "20:05");
        expect(screen.queryByText("Memuat usulan target...")).toBeNull();
    });

    it("AC89: a failed proposal leaves the finish open, and a manual finish saves", async () => {
        vi.mocked(service.targetSuggestion).mockRejectedValueOnce(new ApiClientError(500, "Boom"));
        vi.mocked(service.assign).mockResolvedValueOnce(makeTicket({ version: 8 }));
        const onClose = setup("assign", makeTicket({ version: 7, allowed_actions: ["assign"] }));
        await chooseNina();
        fireEvent.click(screen.getByRole("radio", { name: "Tinggi" }));
        expect((await screen.findByRole("alert")).textContent).toBe("Usulan tidak dapat dimuat. Isi target sendiri.");
        await pickDate("Tanggal selesai", "29");
        typeTime(/Jam selesai/, "1000");
        await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Tugaskan" })); });
        await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
        expect(service.assign).toHaveBeenCalledExactlyOnceWith(1087, {
            assignee_id: staffId, priority: "high", target_at: "2026-12-29T10:00:00+07:00", start_mode: "now", version: 7,
        });
    });

    it("F1: a new Mulai sekarang request gets its own server anchor; answers in reverse order keep the latest", async () => {
        const first = deferred<ReturnType<typeof answer>>();
        const second = deferred<ReturnType<typeof answer>>();
        const third = deferred<ReturnType<typeof answer>>();
        vi.mocked(service.targetSuggestion)
            .mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise).mockReturnValueOnce(third.promise);
        setup("assign", makeTicket({ allowed_actions: ["assign"] }));
        fireEvent.click(screen.getByRole("radio", { name: "Tinggi" }));
        fireEvent.click(screen.getByRole("radio", { name: "Jadwalkan" }));
        await pickDate("Tanggal mulai", "28");
        typeTime(/Jam mulai/, "1300");
        fireEvent.click(screen.getByRole("radio", { name: "Mulai sekarang" }));
        await waitFor(() => expect(service.targetSuggestion).toHaveBeenCalledTimes(3));
        await act(async () => { third.resolve(answer(new Date("2026-12-30T07:00:00Z"), new Date("2026-12-20T03:05:00Z"))); });
        await waitFor(() => expect(time(/Jam selesai/)).toHaveProperty("value", "14:00"));
        await act(async () => { second.resolve(answer(new Date("2026-12-31T03:00:00Z"), start28)); });
        await act(async () => { first.resolve(answer(new Date("2026-12-29T03:00:00Z"), new Date("2026-12-20T03:00:00Z"))); });
        expect(time(/Jam selesai/)).toHaveProperty("value", "14:00");
        expect(vi.mocked(service.targetSuggestion).mock.calls).toEqual([
            [1087, { priority: "high" }],
            [1087, { priority: "high", start_at: "2026-12-28T13:00:00+07:00" }],
            [1087, { priority: "high" }],
        ]);
    });

    it("F2: a kept stored start is the anchor after work begins, also without change_start", async () => {
        vi.mocked(service.targetSuggestion).mockResolvedValue(answer(new Date("2026-12-29T03:00:00Z"), start28));
        setupEdit("change_priority", editTicket({ status: "in_progress", allowed_actions: ["change_priority", "change_target"] }));
        fireEvent.click(screen.getByRole("radio", { name: "Rendah" }));
        await waitFor(() => expect(service.targetSuggestion).toHaveBeenCalledTimes(1));
        expect(service.targetSuggestion).toHaveBeenCalledWith(1087, { priority: "low", start_at: start28.toISOString() });
    });

    it("F2: a kept stored start is the anchor of a priority change while Jadwalkan is open", async () => {
        vi.mocked(service.targetSuggestion).mockResolvedValue(answer(new Date("2026-12-29T03:00:00Z"), start28));
        setupEdit("change_priority", editTicket());
        fireEvent.click(screen.getByRole("radio", { name: "Rendah" }));
        await waitFor(() => expect(service.targetSuggestion).toHaveBeenCalledTimes(1));
        expect(service.targetSuggestion).toHaveBeenCalledWith(1087, { priority: "low", start_at: start28.toISOString() });
    });

    it("F2: a legacy new ticket without a start asks the proposal without start_at when the priority changes", async () => {
        vi.mocked(service.targetSuggestion).mockResolvedValue(answer(new Date("2026-12-29T03:00:00Z")));
        setupEdit("change_priority", editTicket({ planned_start_at: null }));
        fireEvent.click(screen.getByRole("radio", { name: "Rendah" }));
        await waitFor(() => expect(service.targetSuggestion).toHaveBeenCalledTimes(1));
        expect(service.targetSuggestion).toHaveBeenCalledWith(1087, { priority: "low" });
    });

    it("F3: Mulai sekarang with a stored finish in the past shows the order message and sends nothing", async () => {
        vi.mocked(service.targetSuggestion).mockResolvedValue(answer(null));
        setupEdit("change_priority", editTicket({ target_at: new Date("2026-12-19T09:00:00Z"), planned_start_at: new Date("2026-12-18T01:00:00Z") }));
        expect(screen.queryByText(orderMessage)).toBeNull();
        fireEvent.click(screen.getByRole("radio", { name: "Mulai sekarang" }));
        expect(await screen.findByText(orderMessage)).toBeTruthy();
        fireEvent.click(screen.getByRole("button", { name: "Simpan" }));
        await act(async () => { await Promise.resolve(); });
        expect(service.changePriority).not.toHaveBeenCalled();
    });

    it("F4: a typed finish keeps the answer of the active request as a proposal, applied only by the button", async () => {
        const pending = deferred<ReturnType<typeof answer>>();
        vi.mocked(service.targetSuggestion).mockReturnValueOnce(pending.promise);
        setup("assign", makeTicket({ allowed_actions: ["assign"] }));
        fireEvent.click(screen.getByRole("radio", { name: "Tinggi" }));
        expect(await screen.findByText("Memuat usulan target...")).toBeTruthy();
        typeTime(/Jam selesai/, "2005");
        await act(async () => { pending.resolve(answer(new Date("2026-12-29T03:00:00Z"))); });
        expect(time(/Jam selesai/)).toHaveProperty("value", "20:05");
        expect(await screen.findByText(/Usulan: .*29 Des 2026, 10[.:]00/)).toBeTruthy();
        fireEvent.click(screen.getByRole("button", { name: "Gunakan usulan" }));
        expect(time(/Jam selesai/)).toHaveProperty("value", "10:00");
    });

    it("F5: an automatic finish is cleared when the latest proposal fails, with the manual hint", async () => {
        vi.mocked(service.targetSuggestion)
            .mockResolvedValueOnce(answer(new Date("2026-12-29T03:00:00Z")))
            .mockRejectedValueOnce(new ApiClientError(500, "Boom"));
        setup("assign", makeTicket({ allowed_actions: ["assign"] }));
        fireEvent.click(screen.getByRole("radio", { name: "Tinggi" }));
        await waitFor(() => expect(time(/Jam selesai/)).toHaveProperty("value", "10:00"));
        fireEvent.click(screen.getByRole("radio", { name: "Sedang" }));
        expect((await screen.findByRole("alert")).textContent).toBe("Usulan tidak dapat dimuat. Isi target sendiri.");
        expect(time(/Jam selesai/)).toHaveProperty("value", "");
    });

    it("F5: an automatic finish is cleared when the latest proposal answers null, with the manual hint", async () => {
        vi.mocked(service.targetSuggestion)
            .mockResolvedValueOnce(answer(new Date("2026-12-29T03:00:00Z")))
            .mockResolvedValueOnce(answer(null));
        setup("assign", makeTicket({ allowed_actions: ["assign"] }));
        fireEvent.click(screen.getByRole("radio", { name: "Tinggi" }));
        await waitFor(() => expect(time(/Jam selesai/)).toHaveProperty("value", "10:00"));
        fireEvent.click(screen.getByRole("radio", { name: "Sedang" }));
        expect(await screen.findByText("Tidak ada usulan target. Isi target sendiri.")).toBeTruthy();
        expect(time(/Jam selesai/)).toHaveProperty("value", "");
    });

    // Target-start QA Q3 (CODE fe r3 F1): each case starts from an active proposal that differs from the stored finish (16:00),
    // so a branch that stops restoring the stored finish fails its own case.
    it.each([
        ["a failed proposal", () => Promise.reject(new ApiClientError(500, "Boom")), "Usulan tidak dapat dimuat. Isi target sendiri."],
        ["an empty proposal", () => Promise.resolve(answer(null, start28)), "Tidak ada usulan target. Isi target sendiri."],
    ])("F5 r2: an edit restores the stored finish after %s, and a priority-only change saves without target_at", async (_label, next, hint) => {
        vi.mocked(service.targetSuggestion)
            .mockResolvedValueOnce({ ...answer(new Date("2026-12-29T03:00:00Z"), start28), priority: "low" })
            .mockImplementationOnce(next);
        vi.mocked(service.changePriority).mockResolvedValueOnce(editTicket({ version: 6 }));
        const onClose = setupEdit("change_priority", editTicket());
        fireEvent.click(screen.getByRole("radio", { name: "Rendah" }));
        fireEvent.click(await screen.findByRole("button", { name: "Gunakan usulan" }));
        expect(time(/Jam selesai/)).toHaveProperty("value", "10:00");
        fireEvent.click(screen.getByRole("radio", { name: "Sedang" }));
        expect(await screen.findByText(hint)).toBeTruthy();
        expect(time(/Jam selesai/)).toHaveProperty("value", "16:00");
        await waitFor(() => expect(screen.queryByText("Memuat usulan target...")).toBeNull());
        await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Simpan" })); });
        await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
        const [, body] = vi.mocked(service.changePriority).mock.calls[0];
        expect(body).not.toHaveProperty("target_at");
        expect(body).toHaveProperty("priority", "medium");
    });

    it("F3 r1: an edit with a stored finish shows the empty-proposal message and keeps the manual finish", async () => {
        vi.mocked(service.targetSuggestion).mockResolvedValueOnce(answer(null, start28));
        setupEdit("change_priority", editTicket());
        fireEvent.click(screen.getByRole("radio", { name: "Rendah" }));
        expect(await screen.findByText("Tidak ada usulan target. Isi target sendiri.")).toBeTruthy();
        expect(time(/Jam selesai/)).toHaveProperty("value", "16:00");
    });

    it("F5: a manual finish stays when the latest proposal fails", async () => {
        vi.mocked(service.targetSuggestion)
            .mockResolvedValueOnce(answer(new Date("2026-12-29T03:00:00Z")))
            .mockRejectedValueOnce(new ApiClientError(500, "Boom"));
        setup("assign", makeTicket({ allowed_actions: ["assign"] }));
        fireEvent.click(screen.getByRole("radio", { name: "Tinggi" }));
        await waitFor(() => expect(time(/Jam selesai/)).toHaveProperty("value", "10:00"));
        typeTime(/Jam selesai/, "2005");
        fireEvent.click(screen.getByRole("radio", { name: "Sedang" }));
        expect(await screen.findByRole("alert")).toBeTruthy();
        expect(time(/Jam selesai/)).toHaveProperty("value", "20:05");
    });

    it("AC77, AC82: a scheduled assign asks the proposal from the start and sends both targets", async () => {
        vi.mocked(service.targetSuggestion)
            .mockResolvedValueOnce(answer(new Date("2026-12-21T03:00:00Z")))
            .mockResolvedValueOnce(answer(new Date("2026-12-29T03:00:00Z"), start28));
        vi.mocked(service.assign).mockResolvedValueOnce(makeTicket({ version: 8 }));
        const onClose = setup("assign", makeTicket({ version: 7, allowed_actions: ["assign"] }));
        await chooseNina();
        fireEvent.click(screen.getByRole("radio", { name: "Tinggi" }));
        await waitFor(() => expect(time(/Jam selesai/)).toHaveProperty("value", "10:00"));
        fireEvent.click(screen.getByRole("radio", { name: "Jadwalkan" }));
        await pickDate("Tanggal mulai", "28");
        typeTime(/Jam mulai/, "1300");
        await waitFor(() => expect(service.targetSuggestion).toHaveBeenCalledTimes(2));
        await waitFor(() => expect(screen.getByRole("button", { name: "Tanggal selesai" }).textContent).toContain("29 Desember 2026"));
        await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Tugaskan" })); });
        await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
        expect(service.assign).toHaveBeenCalledExactlyOnceWith(1087, {
            assignee_id: staffId, priority: "high", target_at: "2026-12-29T10:00:00+07:00",
            start_mode: "scheduled", planned_start_at: "2026-12-28T13:00:00+07:00", version: 7,
        });
    });

    it("AC78: Jadwalkan without a date and a time names both fields and sends nothing", async () => {
        setup("assign", makeTicket({ allowed_actions: ["assign"] }));
        fireEvent.click(screen.getByRole("radio", { name: "Jadwalkan" }));
        await submitWhenReady("Tugaskan");
        expect(await screen.findByText("Tanggal mulai wajib diisi")).toBeTruthy();
        expect(screen.getByText("Jam mulai wajib diisi")).toBeTruthy();
        expect(service.assign).not.toHaveBeenCalled();
    });

    it("AC80: a scheduled start that is not after now is refused beside the start and nothing is sent", async () => {
        vi.mocked(service.targetSuggestion).mockResolvedValue(answer(new Date("2026-12-29T03:00:00Z"), new Date("2026-12-20T02:00:00Z")));
        setup("assign", makeTicket({ version: 7, allowed_actions: ["assign"] }));
        await chooseNina();
        fireEvent.click(screen.getByRole("radio", { name: "Tinggi" }));
        await waitFor(() => expect(time(/Jam selesai/)).toHaveProperty("value", "10:00"));
        fireEvent.click(screen.getByRole("radio", { name: "Jadwalkan" }));
        await pickDate("Tanggal mulai", "20");
        typeTime(/Jam mulai/, "0900");
        await waitFor(() => expect(screen.queryByText("Memuat usulan target...")).toBeNull());
        await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Tugaskan" })); });
        expect(await screen.findByText("Pilih waktu mulai setelah waktu sekarang.")).toBeTruthy();
        expect(service.assign).not.toHaveBeenCalled();
    });

    it("AC86: a changed start alone goes to change priority without the finish and without a priority", async () => {
        vi.mocked(service.targetSuggestion).mockResolvedValue(answer(null, new Date("2026-12-28T04:00:00Z")));
        vi.mocked(service.changePriority).mockResolvedValueOnce(editTicket({ version: 6 }));
        const onClose = setupEdit("change_priority", editTicket({ target_at: new Date("2026-12-29T09:00:00Z") }));
        typeTime(/Jam mulai/, "1100");
        await waitFor(() => expect(screen.queryByText("Memuat usulan target...")).toBeNull());
        await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Simpan" })); });
        await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
        expect(service.changePriority).toHaveBeenCalledExactlyOnceWith(1087, {
            start_mode: "scheduled", planned_start_at: "2026-12-28T11:00:00+07:00", version: 5,
        });
    });
});

describe("assignment form errors", () => {
    function setupFull(action: "assign" | "reassign", ticket: ReturnType<typeof makeTicket>) {
        const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
        const store = assignmentStore();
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
        const staff = await screen.findByRole("combobox", { name: /PIC/ });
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

// Multiple IT staff (AC93, AC94, AC98, AC99; ui.md → Multiple IT staff per ticket, N12).
describe("assignment form: PIC and Pendamping", () => {
    const helperBox = () => screen.findByRole("combobox", { name: /Pendamping/ });
    async function openHelpers() {
        const box = await helperBox();
        await waitFor(() => expect(box).toHaveProperty("disabled", false));
        fireEvent.click(box);
    }
    async function chooseHelper(name: RegExp) {
        await openHelpers();
        fireEvent.click(await screen.findByRole("option", { name }));
        fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
    }
    const citra = { id: citraId, name: "Citra" };
    const nina = { id: staffId, name: "Nina" };
    const adi = { id: previousStaffId, name: "Adi" };

    it("AC93: Tugaskan sends the chosen helpers as helper_ids with the PIC", async () => {
        vi.mocked(service.targetSuggestion).mockResolvedValueOnce({ priority: "high", hours: 8, start_at: new Date("2026-12-17T03:00:00Z"), suggested_at: target });
        vi.mocked(service.assign).mockResolvedValueOnce(makeTicket({ version: 8 }));
        const onClose = setup("assign", makeTicket({ version: 7, allowed_actions: ["assign"] }));
        await chooseNina();
        await chooseHelper(/Citra \(1 tiket terbuka\)/);
        fireEvent.click(screen.getByRole("radio", { name: "Tinggi" }));
        await waitFor(() => expect(screen.getByRole("textbox", { name: /Jam selesai/ })).toHaveProperty("value", "19:30"));
        fireEvent.click(screen.getByRole("button", { name: "Tugaskan" }));
        await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
        expect(service.assign).toHaveBeenCalledExactlyOnceWith(1087, {
            assignee_id: staffId, priority: "high", target_at: "2099-12-16T19:30:00+07:00", start_mode: "now", helper_ids: [citraId], version: 7,
        });
    });

    it("the PIC is not an option of Pendamping, and Pendamping is optional", async () => {
        setup("assign", makeTicket({ version: 7, allowed_actions: ["assign"] }));
        await chooseNina();
        expect((await helperBox()).textContent).toContain("Pilih pendamping");
        await openHelpers();
        expect(await screen.findByRole("option", { name: /Citra/ })).toBeTruthy();
        expect(screen.queryByRole("option", { name: /Nina/ })).toBeNull();
    });

    it("AC99: choosing a person as PIC removes that person from Pendamping", async () => {
        setup("assign", makeTicket({ version: 7, allowed_actions: ["assign"] }));
        await chooseHelper(/Nina \(2 tiket terbuka\)/);
        expect(screen.getByRole("button", { name: "Hapus Nina (2 tiket terbuka)" })).toBeTruthy();
        await chooseNina();
        expect(screen.queryByRole("button", { name: /Hapus Nina/ })).toBeNull();
    });

    it("AC99: Alihkan opens with the saved helpers and sends no helper_ids while they stay the same", async () => {
        const ticket = makeTicket({
            version: 7, priority: "high", target_at: target, assignee: adi, helpers: [citra], allowed_actions: ["reassign", "change_target"],
        });
        vi.mocked(service.reassign).mockResolvedValueOnce({ ...ticket, version: 8 });
        const onClose = setup("reassign", ticket);
        expect(await screen.findByRole("button", { name: /Hapus Citra/ })).toBeTruthy();
        await chooseNina();
        fireEvent.click(screen.getByRole("button", { name: "Alihkan" }));
        await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
        expect(service.reassign).toHaveBeenCalledExactlyOnceWith(1087, { assignee_id: staffId, version: 7 });
    });

    it("AC99: Alihkan to a saved helper takes that helper out of the list and sends the new list", async () => {
        const ticket = makeTicket({
            version: 7, priority: "high", target_at: target, assignee: adi, helpers: [nina, citra], allowed_actions: ["reassign", "change_target"],
        });
        vi.mocked(service.reassign).mockResolvedValueOnce({ ...ticket, version: 8 });
        const onClose = setup("reassign", ticket);
        await chooseNina();
        expect(screen.queryByRole("button", { name: /Hapus Nina/ })).toBeNull();
        fireEvent.click(screen.getByRole("button", { name: "Alihkan" }));
        await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
        expect(service.reassign).toHaveBeenCalledExactlyOnceWith(1087, { assignee_id: staffId, helper_ids: [citraId], version: 7 });
    });

    describe("Ubah Penugasan", () => {
        const ticket = () => makeTicket({
            status: "in_progress", version: 7, priority: "high", target_at: target, assignee: adi, helpers: [citra], allowed_actions: ["change_priority"],
        });

        const editable = () => makeTicket({
            ...ticket(), helpers: [nina, citra], allowed_actions: ["change_priority", "reassign", "change_helpers"],
        });

        it("AC18: uses the success variant to save and the primary variant to transfer", async () => {
            setup("change_priority", editable());
            expect(screen.getByRole("button", { name: "Simpan" }).classList.contains("bg-success")).toBe(true);

            await chooseNina();
            expect(screen.getByRole("button", { name: "Alihkan" }).classList.contains("bg-primary")).toBe(true);

            fireEvent.click(screen.getByRole("combobox", { name: /PIC/ }));
            fireEvent.click(await screen.findByRole("option", { name: /Adi/ }));
            expect(screen.getByRole("button", { name: "Simpan" }).classList.contains("bg-success")).toBe(true);
        });

        it("preselects the PIC and transfers the ticket and helper changes in one request", async () => {
            vi.mocked(service.reassign).mockResolvedValueOnce({ ...editable(), assignee: nina, helpers: [citra], version: 8 });
            const onClose = setup("change_priority", editable());
            expect((await screen.findByRole("combobox", { name: /PIC/ })).textContent).toContain("Adi");
            expect(screen.getByRole("button", { name: "Simpan" })).toBeTruthy();
            await chooseNina();
            expect(screen.queryByRole("button", { name: /Hapus Nina/ })).toBeNull();
            fireEvent.click(screen.getByRole("button", { name: "Alihkan" }));
            await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
            expect(service.reassign).toHaveBeenCalledExactlyOnceWith(1087, { assignee_id: staffId, helper_ids: [citraId], version: 7 });
            expect(service.changePriority).not.toHaveBeenCalled();
        });

        it("returns to a normal save when the admin restores the current PIC", async () => {
            const original = { ...editable(), helpers: [citra] };
            vi.mocked(service.changePriority).mockResolvedValueOnce({ ...original, priority: "medium", version: 8 });
            const onClose = setup("change_priority", original);
            await chooseNina();
            expect(screen.getByRole("button", { name: "Alihkan" })).toBeTruthy();
            fireEvent.click(screen.getByRole("combobox", { name: /PIC/ }));
            fireEvent.click(await screen.findByRole("option", { name: /Adi/ }));
            expect(screen.queryByRole("button", { name: "Alihkan" })).toBeNull();
            fireEvent.click(screen.getByRole("radio", { name: "Sedang" }));
            fireEvent.click(screen.getByRole("button", { name: "Simpan" }));
            await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
            expect(service.changePriority).toHaveBeenCalledExactlyOnceWith(1087, { priority: "medium", version: 7 });
            expect(service.reassign).not.toHaveBeenCalled();
        });

        it("keeps an edit available without a replacement and saves only changed fields", async () => {
            vi.mocked(directory.list).mockResolvedValueOnce({
                items: [], total: 0, page: 1, take: 100, query: { it_staff: true, page: 1, take: 100 },
            });
            vi.mocked(service.changePriority).mockResolvedValueOnce({ ...editable(), priority: "medium", version: 8 });
            const onClose = setup("change_priority", editable());
            await screen.findByRole("button", { name: "Muat Ulang Staf IT" });
            expect(screen.getByRole("combobox", { name: /PIC/ })).toHaveProperty("disabled", true);
            fireEvent.click(screen.getByRole("radio", { name: "Sedang" }));
            fireEvent.click(screen.getByRole("button", { name: "Simpan" }));
            await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
            expect(service.changePriority).toHaveBeenCalledExactlyOnceWith(1087, { priority: "medium", version: 7 });
            expect(service.reassign).not.toHaveBeenCalled();
        });

        it("AC98: opens with the title, loads the staff, shows the saved helpers, and has no PIC field", async () => {
            setup("change_priority", ticket());
            expect(await screen.findByRole("dialog", { name: /Ubah Penugasan TKT-1087/ })).toBeTruthy();
            expect(await screen.findByRole("button", { name: /Hapus Citra/ })).toBeTruthy();
            expect(directory.list).toHaveBeenCalledWith({ it_staff: true, take: 100 });
            expect(screen.queryByRole("combobox", { name: /PIC/ })).toBeNull();
            await openHelpers();
            expect(await screen.findByRole("option", { name: /Dewi/ })).toBeTruthy();
            expect(screen.queryByRole("option", { name: /Adi/ })).toBeNull();
        });

        it("AC98: sends only helper_ids with the version when only the helpers change", async () => {
            vi.mocked(service.changePriority).mockResolvedValueOnce(ticket());
            const onClose = setup("change_priority", ticket());
            await chooseHelper(/Dewi \(0 tiket terbuka\)/);
            fireEvent.click(screen.getByRole("button", { name: "Simpan" }));
            await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
            expect(service.changePriority).toHaveBeenCalledExactlyOnceWith(1087, { helper_ids: [citraId, dewiId], version: 7 });
        });

        it("AC98: removing the last helper sends an empty list", async () => {
            vi.mocked(service.changePriority).mockResolvedValueOnce(ticket());
            const onClose = setup("change_priority", ticket());
            await removeHelper(/Hapus Citra/);
            fireEvent.click(screen.getByRole("button", { name: "Simpan" }));
            await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
            expect(service.changePriority).toHaveBeenCalledExactlyOnceWith(1087, { helper_ids: [], version: 7 });
        });

        it("a 403 on the staff list keeps the dialog open, marks Pendamping as not loaded, and still saves the priority", async () => {
            vi.mocked(directory.list).mockRejectedValue(new ApiClientError(403, "Forbidden"));
            vi.mocked(service.changePriority).mockResolvedValueOnce(ticket());
            const onClose = setup("change_priority", ticket());
            expect(await screen.findByText("Staf IT tidak dapat dimuat.")).toBeTruthy();
            expect(screen.getByRole("combobox", { name: /Pendamping/ })).toHaveProperty("disabled", true);
            fireEvent.click(screen.getByRole("radio", { name: "Rendah" }));
            fireEvent.click(screen.getByRole("button", { name: "Simpan" }));
            await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
            expect(service.changePriority).toHaveBeenCalledExactlyOnceWith(1087, { priority: "low", version: 7 });
        });

        it("a 500 on the staff list shows Coba Lagi, and the button loads the staff again", async () => {
            vi.mocked(directory.list).mockRejectedValue(new ApiClientError(500, "Server error"));
            setup("change_priority", ticket());
            expect(await screen.findByText("Staf IT tidak dapat dimuat.")).toBeTruthy();
            expect(directory.list).toHaveBeenCalledTimes(1);
            const retry = screen.getByRole("button", { name: "Coba Lagi" });
            await waitFor(() => expect(retry).toHaveProperty("disabled", false));
            fireEvent.click(retry);
            await waitFor(() => expect(directory.list).toHaveBeenCalledTimes(2));
        });

        it("a 401 on the staff list goes to the error boundary, not to a read-only Pendamping (F5)", async () => {
            vi.spyOn(console, "error").mockImplementation(() => undefined);
            vi.mocked(directory.list).mockRejectedValue(new ApiClientError(401, "Unauthorized"));
            class Boundary extends Component<{ children: ReactNode }, { status?: number }> {
                state: { status?: number } = {};
                static getDerivedStateFromError(error: unknown) { return { status: error instanceof ApiClientError ? error.status : 0 }; }
                render() { return this.state.status === undefined ? this.props.children : `boundary:${this.state.status}`; }
            }
            const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
            render(<Provider store={assignmentStore()}><QueryClientProvider client={client}><Boundary>
                <AssignmentDialog action="change_priority" ticket={ticket()} onClose={vi.fn()} />
            </Boundary></QueryClientProvider></Provider>);
            expect(await screen.findByText("boundary:401")).toBeTruthy();
        });

        it("A16: a saved helper who left the IT staff list stays visible by name and can be removed", async () => {
            const eko = { id: "44444444-4444-4444-8444-444444444444", name: "Eko" };
            vi.mocked(service.changePriority).mockResolvedValueOnce(ticket());
            const onClose = setup("change_priority", makeTicket({
                status: "in_progress", version: 7, priority: "high", target_at: target, assignee: adi, helpers: [citra, eko],
                allowed_actions: ["change_priority"],
            }));
            await removeHelper("Hapus Eko");
            expect(screen.queryByRole("button", { name: "Hapus Eko" })).toBeNull();
            fireEvent.click(screen.getByRole("button", { name: "Simpan" }));
            await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
            expect(service.changePriority).toHaveBeenCalledExactlyOnceWith(1087, { helper_ids: [citraId], version: 7 });
        });

        it.each([[["helper_ids"]], [["helper_ids", 0]]])("AC94: a 422 on %j shows Pendamping tidak valid at the field", async (path) => {
            vi.mocked(service.changePriority).mockRejectedValueOnce(
                new ApiClientError(422, "Validasi gagal", { details: [{ path, message: "Pendamping tidak valid" }] }),
            );
            const onClose = setup("change_priority", ticket());
            await removeHelper(/Hapus Citra/);
            fireEvent.click(screen.getByRole("button", { name: "Simpan" }));
            expect(await screen.findByText("Pendamping tidak valid")).toBeTruthy();
            expect(onClose).not.toHaveBeenCalled();
        });
    });
});
