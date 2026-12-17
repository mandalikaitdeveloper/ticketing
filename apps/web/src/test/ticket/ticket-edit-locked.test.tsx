/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { Provider, createStore } from "jotai";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TicketDetailPage } from "@/features/ticket/components/ticket-detail-page";
import * as service from "@/features/ticket/ticket.service";
import * as replies from "@/features/ticket/reply/reply.service";
import { ApiClientError } from "@/lib/api";
import { category, makeTicket, stubFormObservers } from "./ticket.fixture";

vi.mock("@tanstack/react-router", async (importOriginal) => ({
    ...await importOriginal<typeof import("@tanstack/react-router")>(),
    Link: ({ to, children }: { to: string; children: ReactNode }) => <a href={to}>{children}</a>,
}));
vi.mock("@/features/ticket/ticket.service", () => ({
    detail: vi.fn(), changes: vi.fn(), edit: vi.fn(), cancel: vi.fn(), categories: vi.fn(),
}));
vi.mock("@/features/ticket/reply/reply.service", () => ({ list: vi.fn() }));

const lockedText = "Jenis dan kategori sudah ditetapkan oleh Admin IT dan tidak dapat diubah.";

beforeEach(() => {
    stubFormObservers();
    vi.mocked(replies.list).mockResolvedValue({ items: [], total: 0, page: 1, take: 20, query: { page: 1, take: 20 } });
    vi.mocked(service.changes).mockResolvedValue({ items: [], total: 0, page: 1, take: 20, query: { page: 1, take: 20 } });
    vi.mocked(service.categories).mockResolvedValue({ items: [category] });
});
afterEach(() => { vi.resetAllMocks(); vi.unstubAllGlobals(); });

function setup() {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<Provider store={createStore()}><QueryClientProvider client={client}>
        <TicketDetailPage number={1087} page={1} onHistoryPageChange={vi.fn()} />
    </QueryClientProvider></Provider>);
}

async function openEdit() {
    fireEvent.click(await screen.findByRole("button", { name: "Ubah" }));
    return within(await screen.findByRole("dialog", { name: "Ubah Tiket" }));
}

// ticket ui.md → Edit dialog, type_category_locked (BR33, AC64, Rev.01 gap C9).
describe("requester edit after an IT Admin reclassified the ticket", () => {
    it("keeps title and description editable and locks type and category with a helper text", async () => {
        vi.mocked(service.detail).mockResolvedValue(makeTicket({ type_category_locked: true }));
        setup();
        const modal = await openEdit();
        expect(modal.getByText(lockedText)).toBeTruthy();
        for (const radio of modal.getAllByRole("radio")) expect(radio).toHaveProperty("disabled", true);
        expect(modal.getByRole("combobox", { name: /Kategori/ })).toHaveProperty("disabled", true);
        expect(modal.getByRole("textbox", { name: /Judul/ })).toHaveProperty("readOnly", false);
        expect(modal.getByRole("textbox", { name: /Deskripsi/ })).toHaveProperty("readOnly", false);
    });

    it("shows no helper text and leaves type and category free while the ticket is not locked", async () => {
        vi.mocked(service.detail).mockResolvedValue(makeTicket());
        setup();
        const modal = await openEdit();
        expect(modal.queryByText(lockedText)).toBeNull();
        for (const radio of modal.getAllByRole("radio")) expect(radio).toHaveProperty("disabled", false);
    });

    it("sends the stored type and category of a locked ticket with the edited title", async () => {
        const locked = makeTicket({ type_category_locked: true, type: "service" });
        vi.mocked(service.detail).mockResolvedValue(locked);
        vi.mocked(service.edit).mockResolvedValue({ ...locked, title: "VPN baru", version: 2 });
        setup();
        const modal = await openEdit();
        fireEvent.change(modal.getByRole("textbox", { name: /Judul/ }), { target: { value: "VPN baru" } });
        const submit = modal.getByRole("button", { name: "Simpan" });
        await waitFor(() => expect(submit).toHaveProperty("disabled", false));
        fireEvent.click(submit);
        await waitFor(() => expect(service.edit).toHaveBeenCalledExactlyOnceWith(1087, {
            title: "VPN baru", description: locked.description, type: "service", category_id: category.id, version: 1,
        }));
    });

    it("on 409 TYPE_CATEGORY_LOCKED keeps the dialog and the typed text, shows the helper text, and locks the fields", async () => {
        vi.mocked(service.detail).mockResolvedValueOnce(makeTicket())
            .mockResolvedValue(makeTicket({ type_category_locked: true, type: "service" }));
        vi.mocked(service.edit).mockRejectedValueOnce(
            new ApiClientError(409, "Locked", { success: false, code: "TYPE_CATEGORY_LOCKED", message: "Locked" }));
        setup();
        const modal = await openEdit();
        fireEvent.change(modal.getByRole("textbox", { name: /Judul/ }), { target: { value: "Judul baru" } });
        const submit = modal.getByRole("button", { name: "Simpan" });
        await waitFor(() => expect(submit).toHaveProperty("disabled", false));
        fireEvent.click(submit);

        const alert = await modal.findByRole("alert");
        expect(alert.textContent).toBe(lockedText);
        // ticket ui.md: the message is an Alert component, not a bare paragraph.
        expect(alert.getAttribute("data-slot")).toBe("alert");
        expect(screen.getByRole("dialog", { name: "Ubah Tiket" })).toBeTruthy();
        expect(modal.getByRole("textbox", { name: /Judul/ })).toHaveProperty("value", "Judul baru");
        await waitFor(() => {
            for (const radio of modal.getAllByRole("radio")) expect(radio).toHaveProperty("disabled", true);
        });
        // The detail loads again after the 409 (the first call is the page load).
        expect(vi.mocked(service.detail).mock.calls.length).toBeGreaterThanOrEqual(2);
    });

    it("on a stale 409 keeps the dialog and the typed text, reloads the detail, and sends the new version next (F9)", async () => {
        vi.mocked(service.detail).mockResolvedValueOnce(makeTicket({ version: 1 }))
            .mockResolvedValue(makeTicket({ version: 2 }));
        vi.mocked(service.edit).mockRejectedValueOnce(new ApiClientError(409, "Stale", { code: "STALE_VERSION" }));
        setup();
        const modal = await openEdit();
        fireEvent.change(modal.getByRole("textbox", { name: /Judul/ }), { target: { value: "Judul baru" } });
        const submit = modal.getByRole("button", { name: "Simpan" });
        await waitFor(() => expect(submit).toHaveProperty("disabled", false));
        fireEvent.click(submit);

        await waitFor(() => expect(vi.mocked(service.detail).mock.calls.length).toBeGreaterThanOrEqual(2));
        await waitFor(() => expect(submit).toHaveProperty("disabled", false));
        expect(screen.getByRole("dialog", { name: "Ubah Tiket" })).toBeTruthy();
        expect(modal.getByRole("textbox", { name: /Judul/ })).toHaveProperty("value", "Judul baru");

        vi.mocked(service.edit).mockResolvedValueOnce(makeTicket({ version: 3 }));
        fireEvent.click(submit);
        await waitFor(() => expect(service.edit).toHaveBeenCalledTimes(2));
        expect(vi.mocked(service.edit).mock.calls[1]?.[1]).toMatchObject({ title: "Judul baru", version: 2 });
    });

    it("on a 409 after which the reloaded ticket no longer allows an edit, closes the dialog (F9)", async () => {
        vi.mocked(service.detail).mockResolvedValueOnce(makeTicket())
            .mockResolvedValue(makeTicket({ status: "in_progress", allowed_actions: [] }));
        vi.mocked(service.edit).mockRejectedValueOnce(new ApiClientError(409, "Status", { code: "TICKET_STATUS_CONFLICT" }));
        setup();
        const modal = await openEdit();
        const submit = modal.getByRole("button", { name: "Simpan" });
        await waitFor(() => expect(submit).toHaveProperty("disabled", false));
        fireEvent.click(submit);
        await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    });
});
