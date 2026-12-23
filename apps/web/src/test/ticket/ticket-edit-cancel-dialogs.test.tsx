/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Provider, createStore } from "jotai";
import type { ReactNode } from "react";
import type { ResponseTicketDTO } from "@ticketing/shared/ticket/ticket.schema";
import { ApiClientError } from "@/lib/api";
import { TestTicketDetail } from "./ticket-detail.fixture";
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
    vi.mocked(service.changes).mockResolvedValue({ items: [], total: 0, page: 1, take: 20, query: { page: 1, take: 20 } });
    vi.mocked(service.categories).mockResolvedValue({ items: [category] });
});
afterEach(() => { vi.resetAllMocks(); vi.unstubAllGlobals(); });

function setup() {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<Provider store={createStore()}><QueryClientProvider client={client}>
        <TestTicketDetail number={1087} page={1} onHistoryPageChange={vi.fn()} />
    </QueryClientProvider></Provider>);
}

/** A promise the test settles by hand, so the pending state stays visible. */
function deferred<T>() {
    let resolve!: (value: T) => void;
    const promise = new Promise<T>((done) => { resolve = done; });
    return { promise, resolve };
}

async function openEditDialog() {
    fireEvent.click(await screen.findByRole("button", { name: "Ubah" }));
    const modal = within(await screen.findByRole("dialog", { name: "Ubah Tiket" }));
    const submit = modal.getByRole("button", { name: "Simpan" });
    await waitFor(() => expect(submit).toHaveProperty("disabled", false));
    return { modal, submit };
}

describe("ticket edit dialog", () => {
    it("asks before discarding a dirty edit on Escape", async () => {
        vi.mocked(service.detail).mockResolvedValue(makeTicket());
        setup();
        const { modal } = await openEditDialog();
        const title = modal.getByRole("textbox", { name: /Judul/ });
        fireEvent.change(title, { target: { value: "Judul baru" } });
        fireEvent.keyDown(title, { key: "Escape" });
        expect(await screen.findByRole("dialog", { name: "Buang isian?" })).toBeTruthy();
    });
    it("shows a 422 detail on its field and keeps the dialog open (AC48)", async () => {
        vi.mocked(service.detail).mockResolvedValue(makeTicket());
        vi.mocked(service.edit).mockRejectedValueOnce(new ApiClientError(422, "Invalid", {
            details: [{ path: ["title"], message: "Judul terlalu panjang." }],
        }));
        setup();
        const { modal, submit } = await openEditDialog();
        fireEvent.click(submit);
        expect(await modal.findByText("Judul terlalu panjang.")).toBeTruthy();
        expect(modal.queryByText("Perubahan tidak dapat disimpan. Coba lagi.")).toBeNull();
        expect(screen.getByRole("dialog", { name: "Ubah Tiket" })).toBeTruthy();
    });

    it("shows a general message for a failure that has no field detail", async () => {
        vi.mocked(service.detail).mockResolvedValue(makeTicket());
        vi.mocked(service.edit).mockRejectedValueOnce(new ApiClientError(500, "Server error"));
        setup();
        const { modal, submit } = await openEditDialog();
        fireEvent.click(submit);
        expect(await modal.findByText("Perubahan tidak dapat disimpan. Coba lagi.")).toBeTruthy();
    });

    it("sends the ticket version once while pending and disables the submit", async () => {
        const detail = makeTicket({ version: 7 });
        const pending = deferred<ResponseTicketDTO>();
        vi.mocked(service.detail).mockResolvedValue(detail);
        vi.mocked(service.edit).mockReturnValue(pending.promise);
        setup();
        const { modal, submit } = await openEditDialog();
        fireEvent.click(submit);
        const busy = await modal.findByRole("button", { name: "Menyimpan..." });
        expect(busy).toHaveProperty("disabled", true);
        fireEvent.click(busy);
        fireEvent.submit(busy.closest("form") as HTMLFormElement);
        await act(async () => { await Promise.resolve(); });
        expect(service.edit).toHaveBeenCalledExactlyOnceWith(1087, {
            title: "VPN gudang", description: "VPN terputus saat membuka ERP.", type: "incident",
            category_id: category.id, version: 7,
        });
        await act(async () => { pending.resolve(makeTicket({ version: 8, updated_at: createdAt })); });
        await waitFor(() => expect(screen.queryByRole("dialog", { name: "Ubah Tiket" })).toBeNull());
        expect(service.edit).toHaveBeenCalledTimes(1);
    });
});

describe("ticket cancel dialog", () => {
    async function openCancelDialog() {
        fireEvent.click(await screen.findByRole("button", { name: "Batalkan Tiket" }));
        return within(await screen.findByRole("dialog"));
    }

    it("shows the busy text while pending and sends the version once", async () => {
        const pending = deferred<ResponseTicketDTO>();
        vi.mocked(service.detail).mockResolvedValue(makeTicket({ version: 3 }));
        vi.mocked(service.cancel).mockReturnValue(pending.promise);
        setup();
        const modal = await openCancelDialog();
        fireEvent.click(modal.getByRole("button", { name: "Batalkan Tiket" }));
        const busy = await modal.findByRole("button", { name: "Membatalkan..." });
        expect(busy).toHaveProperty("disabled", true);
        expect(modal.getByRole("button", { name: "Kembali" })).toHaveProperty("disabled", true);
        fireEvent.click(busy);
        await act(async () => { await Promise.resolve(); });
        expect(service.cancel).toHaveBeenCalledExactlyOnceWith(1087, { version: 3 });
        await act(async () => { pending.resolve(makeTicket({ status: "cancelled", version: 4, allowed_actions: [] })); });
        await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
        expect(service.cancel).toHaveBeenCalledTimes(1);
    });

    it("shows a retry message for a failure other than 403, 404, or 409 and keeps the dialog", async () => {
        vi.mocked(service.detail).mockResolvedValue(makeTicket());
        vi.mocked(service.cancel).mockRejectedValueOnce(new ApiClientError(500, "Server error"));
        setup();
        const modal = await openCancelDialog();
        fireEvent.click(modal.getByRole("button", { name: "Batalkan Tiket" }));
        expect(await modal.findByText("Tiket tidak dapat dibatalkan. Coba lagi.")).toBeTruthy();
        expect(modal.getByRole("button", { name: "Batalkan Tiket" })).toHaveProperty("disabled", false);
    });
});
