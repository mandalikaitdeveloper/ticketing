/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Provider, createStore } from "jotai";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AssignmentDialog } from "@/features/ticket/components/assignment/assignment-dialog";
import * as service from "@/features/ticket/ticket.service";
import * as directory from "@/features/department/person/person.service";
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
            id: staffId, name: "Nina", email: "nina@example.test", position: null, role: "it_staff",
            department: null, last_login_at: new Date(), open_tickets: 2,
        }, {
            id: previousStaffId, name: "Adi", email: "adi@example.test", position: null, role: "it_staff",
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

describe("assignment form", () => {
    it("uses the API suggestion, permits a manual WIB time and submits the captured version once", async () => {
        vi.mocked(service.targetSuggestion).mockResolvedValueOnce({ priority: "high", hours: 8, suggested_at: target });
        vi.mocked(service.assign).mockResolvedValueOnce(makeTicket({ version: 8 }));
        const onClose = setup("assign", makeTicket({ version: 7, allowed_actions: ["assign"] }));
        await chooseNina();
        fireEvent.click(screen.getByRole("radio", { name: "Tinggi" }));
        const time = screen.getByRole("textbox", { name: /Jam target/ });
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
            assignee_id: staffId, priority: "high", target_at: "2099-12-16T20:05:00+07:00", version: 7,
        });
    });

    it("reassigns with the version and staff only when the target is locked", async () => {
        const ticket = makeTicket({
            status: "waiting_requester", version: 7, priority: "high", target_at: target,
            assignee: { id: previousStaffId, name: "Adi" }, allowed_actions: ["reassign", "change_priority"],
        });
        vi.mocked(service.reassign).mockResolvedValueOnce({ ...ticket, version: 8 });
        const onClose = setup("reassign", ticket);
        expect(screen.getByRole("textbox", { name: /Jam target/ })).toHaveProperty("disabled", true);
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
