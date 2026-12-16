/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createStore, Provider } from "jotai";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TicketCreatePage } from "@/features/ticket/components/ticket-create-page";
import * as service from "@/features/ticket/ticket.service";
import { ApiClientError } from "@/lib/api";
import { hasUnsavedFormTextAtom } from "@/lib/unsaved-form";
import { makeTicket, category, stubFormObservers } from "./ticket.fixture";

const router = vi.hoisted(() => ({
    navigate: vi.fn(), blocker: vi.fn().mockReturnValue({ status: "idle" }),
}));
vi.mock("@tanstack/react-router", async (importOriginal) => ({
    ...await importOriginal<typeof import("@tanstack/react-router")>(),
    Link: ({ to, children }: { to: string; children: string }) => <a href={to}>{children}</a>,
    useBlocker: router.blocker,
    useNavigate: () => router.navigate,
}));
vi.mock("@/features/ticket/ticket.service", () => ({ create: vi.fn(), categories: vi.fn() }));

const saved = { ...makeTicket({ number: 12, title: "VPN", description: "Terputus" }), replayed: false };
beforeEach(() => {
    stubFormObservers();
    vi.mocked(service.categories).mockResolvedValue({ items: [category] });
});
afterEach(() => { vi.clearAllMocks(); vi.unstubAllGlobals(); });

function setup() {
    const store = createStore();
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const result = render(<Provider store={store}><QueryClientProvider client={client}><TicketCreatePage /></QueryClientProvider></Provider>);
    return { ...result, store };
}

async function fillValidForm() {
    fireEvent.change(screen.getByRole("textbox", { name: /Judul/ }), { target: { value: " VPN " } });
    fireEvent.click(screen.getByRole("radio", { name: "Gangguan" }));
    const categoryTrigger = screen.getByRole("combobox", { name: /Kategori/ });
    await waitFor(() => expect(categoryTrigger).toHaveProperty("disabled", false));
    fireEvent.click(categoryTrigger);
    fireEvent.click(await screen.findByRole("option", { name: "Jaringan" }));
    fireEvent.change(screen.getByRole("textbox", { name: /Deskripsi/ }), { target: { value: "Terputus" } });
}

describe("Buat Tiket", () => {
    it("blocks discard only for non-blank text and clears the flag on exit", () => {
        const { store, unmount } = setup();
        const title = screen.getByRole("textbox", { name: /Judul/ });
        fireEvent.change(title, { target: { value: " " } });
        expect(store.get(hasUnsavedFormTextAtom)).toBe(false);
        fireEvent.change(title, { target: { value: "VPN" } });
        expect(store.get(hasUnsavedFormTextAtom)).toBe(true);
        const config = router.blocker.mock.lastCall?.[0];
        expect(config.enableBeforeUnload).toBe(false);
        expect(config.shouldBlockFn({ current: { pathname: "/ticket/new" }, next: { pathname: "/ticket" } })).toBe(true);
        unmount();
        expect(store.get(hasUnsavedFormTextAtom)).toBe(false);
    });

    it("keeps the key after a retryable failure and rotates it after a conflict", async () => {
        vi.mocked(service.create)
            .mockRejectedValueOnce(new ApiClientError(500, "Server error"))
            .mockRejectedValueOnce(new ApiClientError(409, "Conflict"))
            .mockResolvedValueOnce({ ...saved, allowed_actions: [] });
        const { store } = setup();
        await fillValidForm();
        const submit = screen.getByRole("button", { name: "Buat Tiket" });

        fireEvent.click(submit);
        await screen.findByText("Tiket tidak dapat dibuat. Coba lagi.");
        fireEvent.click(submit);
        await screen.findByText(/Tiket dari isian ini sudah dibuat/);
        fireEvent.click(submit);
        await waitFor(() => expect(router.navigate).toHaveBeenCalledWith({ to: "/ticket/$number", params: { number: "12" }, ignoreBlocker: true }));
        const bodies = vi.mocked(service.create).mock.calls.map(([body]) => body);
        expect(bodies).toHaveLength(3);
        expect(bodies[1]).toEqual(bodies[0]);
        expect(bodies[2]).toMatchObject({ title: "VPN", description: "Terputus", type: "incident", category_id: category.id });
        expect(bodies[2].idempotency_key).not.toBe(bodies[0].idempotency_key);
        expect(store.get(hasUnsavedFormTextAtom)).toBe(false);
    });

    it("keeps server validation on the field and retains the submitted draft", async () => {
        vi.mocked(service.create).mockRejectedValueOnce(new ApiClientError(422, "Invalid", {
            details: [{ path: ["title"], message: "Judul tidak valid." }],
        }));
        setup();
        await fillValidForm();
        fireEvent.click(screen.getByRole("button", { name: "Buat Tiket" }));
        expect(await screen.findByText("Judul tidak valid.")).toBeTruthy();
        expect(screen.getByRole("textbox", { name: /Judul/ })).toHaveProperty("value", " VPN ");
        expect(router.navigate).not.toHaveBeenCalled();
    });
});
