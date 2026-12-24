// @vitest-environment jsdom
import { QueryClientProvider } from "@tanstack/react-query";
import { CatchBoundary } from "@tanstack/react-router";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Provider } from "jotai";
import type { ReactElement } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { assignmentStore, stubFormObservers } from "./ticket.fixture";
import { ApiClientError } from "@/lib/api";
import { MakeQueryClient } from "@/lib/query";
import { PERMISSIONS } from "@/shared/permissions";
import { defaultAssignmentSearch } from "@/features/ticket/ticket.queries";
import { QueueFilters } from "@/features/ticket/components/queue/queue-filters";
import { AssignmentDialog } from "@/features/ticket/components/assignment/assignment-dialog";

vi.mock("@/lib/ssr", () => ({ backendOrigin: () => "", forwardedCookieHeader: () => null }));

const staffId = crypto.randomUUID();
const targetDate = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10);

afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
});

function renderWithPermissions(ui: ReactElement, permissions: string[], status = 200) {
    stubFormObservers();
    const store = assignmentStore(permissions);
    const request = vi.fn(async (_url: string, _init?: RequestInit) => Response.json({
        data: { items: [{ id: staffId, name: "Dwi", open_tickets: 2 }] },
    }, { status }));
    vi.stubGlobal("fetch", request);
    render(
        <Provider store={store}>
            <QueryClientProvider client={MakeQueryClient()}>{ui}</QueryClientProvider>
        </Provider>,
        { onCaughtError: vi.fn() },
    );
    return request;
}

const { ticketReadAll, ticketAssign, personRead } = PERMISSIONS.ticketing;
const dialog = (action: "assign" | "reassign", onClose = vi.fn()) => (
    <AssignmentDialog action={action} onClose={onClose} ticket={{
        number: 1, title: "Test", helpers: [], planned_start_at: null, assignee: action === "assign" ? null : { id: "old", name: "Adi" },
        priority: action === "assign" ? null : "high", type: "incident",
        target_at: action === "assign" ? null : new Date(`${targetDate}T03:00:00Z`), version: 1, allowed_actions: [action],
    }} />
);

it.each([
    ["assign", [ticketReadAll, ticketAssign], /\/tickets\/assignees$/],
    ["reassign", [ticketReadAll, ticketAssign], /\/tickets\/assignees$/],
    ["assign", [ticketReadAll, ticketAssign, personRead], /\/persons\?it_staff=true&take=100$/],
    ["reassign", [ticketReadAll, ticketAssign, personRead], /\/persons\?it_staff=true&take=100$/],
] as const)("loads %s options from the permitted endpoint with %j", async (action, permissions, path) => {
    const request = renderWithPermissions(dialog(action), [...permissions]);
    const picker = screen.getByRole("combobox", { name: /PIC/ });
    await waitFor(() => expect(picker.hasAttribute("disabled")).toBe(false));
    expect(request).toHaveBeenCalledTimes(1);
    expect(request).toHaveBeenCalledWith(expect.stringMatching(path), expect.anything());
});

it.each([
    ["assign", "Tugaskan"],
    ["reassign", "Alihkan"],
] as const)("lets DEV select a worker and submit %s without directory access", async (action, confirm) => {
    const onClose = vi.fn();
    const request = renderWithPermissions(dialog(action, onClose), [ticketReadAll, ticketAssign]);
    const picker = screen.getByRole("combobox", { name: /PIC/ });
    await waitFor(() => expect(picker.hasAttribute("disabled")).toBe(false));
    fireEvent.click(picker);
    fireEvent.click(await screen.findByRole("option", { name: /Dwi/ }));
    expect(picker.textContent).toContain("Dwi");

    if (action === "assign") {
        request.mockResolvedValueOnce(Response.json({
            data: { priority: "high", hours: 8, start_at: new Date().toISOString(), suggested_at: `${targetDate}T03:00:00Z` },
        }));
        fireEvent.click(screen.getByRole("radio", { name: "Tinggi" }));
        await screen.findByDisplayValue("10:00");
    }

    request.mockResolvedValueOnce(Response.json({ data: { number: 1, version: 2, assignee: { id: staffId, name: "Dwi" } } }));
    fireEvent.click(screen.getByRole("button", { name: confirm }));
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));

    const posts = request.mock.calls.filter(([, init]) => init?.method === "POST");
    expect(posts).toHaveLength(1);
    expect(posts[0][0]).toMatch(new RegExp(`/tickets/1/${action}$`));
    expect(JSON.parse(String(posts[0][1]?.body))).toEqual({
        assignee_id: staffId, version: 1,
        ...(action === "assign" && { priority: "high", start_mode: "now", target_at: `${targetDate}T10:00:00+07:00` }),
    });
    expect(request.mock.calls.some(([url]) => String(url).includes("/persons"))).toBe(false);
});

it("keeps a staff lookup 403 inside the dialog and blocks submission", async () => {
    renderWithPermissions(dialog("assign"), [ticketReadAll, ticketAssign], 403);
    await screen.findByText("Staf IT tidak dapat dimuat.");
    expect(screen.getByRole("button", { name: "Tugaskan" }).hasAttribute("disabled")).toBe(true);
    expect(screen.getByRole("button", { name: "Batal" }).hasAttribute("disabled")).toBe(false);
});

const filters = <QueueFilters query={{ ...defaultAssignmentSearch, view: "assigned" }}
    search="" setSearch={vi.fn()} update={vi.fn()} reset={vi.fn()} />;

it.each([dialog("assign"), filters])("propagates expired staff sessions to the error boundary %#", async (ui) => {
    const caught = vi.fn();
    renderWithPermissions(
        <CatchBoundary getResetKey={() => 1} onCatch={caught} errorComponent={() => <p>Sesi berakhir</p>}>
            {ui}
        </CatchBoundary>,
        [ticketReadAll, ticketAssign], 401,
    );
    await screen.findByText("Sesi berakhir");
    expect(caught.mock.calls[0][0]).toBeInstanceOf(ApiClientError);
    expect(caught.mock.calls[0][0].status).toBe(401);
});

it("skips the staff filter for a read-only queue viewer without directory access", async () => {
    const request = renderWithPermissions(filters, [ticketReadAll]);
    await act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));
    expect(request).not.toHaveBeenCalled();
    expect(screen.queryByLabelText(/staf IT/)).toBeNull();
    expect(screen.getByLabelText("Prioritas")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Filter" }));
    expect(await screen.findByRole("dialog")).toBeTruthy();
    expect(screen.queryByText("Staf IT")).toBeNull();
    expect(request).not.toHaveBeenCalled();
});

it("shows a shared staff filter and clears just that filter without fetching the directory", async () => {
    const update = vi.fn();
    const query = { ...defaultAssignmentSearch, view: "assigned", priority: "high", assignee_id: crypto.randomUUID() } as const;
    const request = renderWithPermissions(
        <QueueFilters query={query} search="" setSearch={vi.fn()} update={update} reset={vi.fn()} />, [ticketReadAll],
    );
    const remove = screen.getByRole("button", { name: "Hapus filter staf IT" });
    expect(remove.textContent?.trim()).toBe("Hapus filter staf IT");
    fireEvent.click(remove);
    await act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));
    expect(update.mock.calls[0][0]).toStrictEqual({ assignee_id: undefined });
    fireEvent.click(screen.getByRole("button", { name: "Filter (2)" }));
    const sheetRemove = await screen.findByRole("button", { name: "Hapus filter staf IT" });
    expect(sheetRemove.classList.contains("min-h-11")).toBe(true);
    fireEvent.click(sheetRemove);
    expect(screen.queryByRole("button", { name: "Hapus filter staf IT" })).toBeNull();
    expect(update).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Terapkan" }));
    expect(update).toHaveBeenNthCalledWith(2, {
        status: undefined, type: undefined, assignee_id: undefined, priority: "high",
    });
    expect(request).not.toHaveBeenCalled();
});

it("shows an active staff filter even after the selected worker leaves the eligible list", async () => {
    const query = { ...defaultAssignmentSearch, view: "assigned", assignee_id: crypto.randomUUID() } as const;
    renderWithPermissions(
        <QueueFilters query={query} search="" setSearch={vi.fn()} update={vi.fn()} reset={vi.fn()} />, [ticketReadAll, ticketAssign],
    );
    await screen.findByRole("button", { name: "Hapus filter staf IT" });
    expect(screen.queryByLabelText("Staf IT")).toBeNull();
});

it.each([
    [ticketAssign, /\/tickets\/assignees$/],
    [personRead, /\/persons\?it_staff=true&take=100$/],
] as const)("loads the assigned queue filter with %s", async (permission, path) => {
    const request = renderWithPermissions(filters, [ticketReadAll, permission]);
    await screen.findByLabelText("Staf IT");
    expect(request).toHaveBeenCalledTimes(1);
    expect(request).toHaveBeenCalledWith(expect.stringMatching(path), expect.anything());
});
