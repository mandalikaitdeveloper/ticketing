/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { Provider, createStore } from "jotai";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TicketCreatePage } from "@/features/ticket/components/ticket-create-page";
import { TicketDetailPage } from "@/features/ticket/components/ticket-detail-page";
import * as service from "@/features/ticket/ticket.service";
import * as replies from "@/features/ticket/reply/reply.service";
import { category, makeTicket, stubFormObservers } from "../ticket.fixture";

vi.mock("@tanstack/react-router", async (importOriginal) => ({
    ...await importOriginal<typeof import("@tanstack/react-router")>(),
    Link: ({ to, children }: { to: string; children: ReactNode }) => <a href={to}>{children}</a>,
    useBlocker: () => ({ status: "idle" }),
    useNavigate: () => vi.fn(),
}));
vi.mock("@/features/ticket/ticket.service", () => ({
    create: vi.fn(), categories: vi.fn(), detail: vi.fn(), changes: vi.fn(),
}));
vi.mock("@/features/ticket/reply/reply.service", () => ({ list: vi.fn() }));

beforeEach(() => {
    stubFormObservers();
    window.localStorage.clear();
    window.sessionStorage.clear();
    vi.mocked(service.categories).mockResolvedValue({ items: [category] });
    vi.mocked(service.changes).mockResolvedValue({ items: [], total: 0, page: 1, take: 20, query: { page: 1, take: 20 } });
    vi.mocked(replies.list).mockResolvedValue({ items: [], total: 0, page: 1, take: 20, query: { page: 1, take: 20 } });
});
afterEach(() => { vi.resetAllMocks(); vi.unstubAllGlobals(); });

function mount(page: ReactNode) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    // A new store per mount, like a new page load: no state survives the reload.
    return render(<Provider store={createStore()}><QueryClientProvider client={client}>{page}</QueryClientProvider></Provider>);
}

const passwordWarning = "Jangan menulis kata sandi di deskripsi.";

describe("ticket create gaps: Buat Tiket", () => {
    it("AC38: a title that was typed and not sent is gone after the page loads again, and nothing is stored", async () => {
        const first = mount(<TicketCreatePage />);
        fireEvent.change(screen.getByRole("textbox", { name: /Judul/ }), { target: { value: "VPN gudang putus" } });
        fireEvent.change(screen.getByRole("textbox", { name: /Deskripsi/ }), { target: { value: "Tidak bisa masuk." } });
        expect(screen.getByRole("textbox", { name: /Judul/ })).toHaveProperty("value", "VPN gudang putus");
        first.unmount();
        cleanup();

        mount(<TicketCreatePage />);
        expect(screen.getByRole("textbox", { name: /Judul/ })).toHaveProperty("value", "");
        expect(screen.getByRole("textbox", { name: /Deskripsi/ })).toHaveProperty("value", "");
        expect(window.localStorage).toHaveLength(0);
        expect(window.sessionStorage).toHaveLength(0);
        expect(service.create).not.toHaveBeenCalled();
    });

    it("AC55: the create form shows the warning about passwords in the description", () => {
        mount(<TicketCreatePage />);
        const warning = screen.getByText(passwordWarning);
        expect(screen.getByRole("textbox", { name: /Deskripsi/ }).getAttribute("aria-describedby")).toContain(warning.id);
    });
});

describe("ticket create gaps: Ubah Tiket", () => {
    it("AC55: the edit form shows the warning about passwords in the description", async () => {
        vi.mocked(service.detail).mockResolvedValue(makeTicket());
        mount(<TicketDetailPage number={1087} page={1} onHistoryPageChange={vi.fn()} />);
        fireEvent.click(await screen.findByRole("button", { name: "Ubah" }));
        const dialog = within(await screen.findByRole("dialog", { name: "Ubah Tiket" }));
        await waitFor(() => expect(dialog.getByRole("button", { name: "Simpan" })).toHaveProperty("disabled", false));
        const warning = dialog.getByText(passwordWarning);
        expect(dialog.getByRole("textbox", { name: /Deskripsi/ }).getAttribute("aria-describedby")).toContain(warning.id);
    });
});
