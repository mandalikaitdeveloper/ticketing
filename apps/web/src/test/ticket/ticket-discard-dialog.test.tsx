/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRootRoute, createRoute, createRouter, Link, Outlet, RouterProvider } from "@tanstack/react-router";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createStore, Provider } from "jotai";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TicketCreatePage } from "@/features/ticket/components/ticket-create-page";
import * as service from "@/features/ticket/ticket.service";
import { category, stubFormObservers } from "./ticket.fixture";

vi.mock("@/features/ticket/ticket.service", () => ({ create: vi.fn(), categories: vi.fn() }));

beforeEach(() => {
    stubFormObservers();
    vi.mocked(service.categories).mockResolvedValue({ items: [category] });
});
afterEach(() => { vi.clearAllMocks(); vi.unstubAllGlobals(); });

/**
 * The real router and the real `useBlocker` (no mock): the create page sits at /ticket/new, the list at /ticket, a menu link at /ticket/new
 * leads to /me. The tests start on /ticket/new, type a title, and leave by Batal or by the menu link.
 */
async function openCreateForm() {
    const root = createRootRoute({
        component: () => (
            <>
                <nav><Link to="/me">Profil Saya</Link></nav>
                <Outlet />
            </>
        ),
    });
    const list = createRoute({ getParentRoute: () => root, path: "/ticket", component: () => <h1>Daftar Tiket Saya</h1> });
    const create = createRoute({ getParentRoute: () => root, path: "/ticket/new", component: TicketCreatePage });
    const profile = createRoute({ getParentRoute: () => root, path: "/me", component: () => <h1>Halaman Profil</h1> });
    const router = createRouter({
        routeTree: root.addChildren([list, create, profile]),
        history: createMemoryHistory({ initialEntries: ["/ticket/new"] }),
    });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<Provider store={createStore()}><QueryClientProvider client={client}><RouterProvider router={router} /></QueryClientProvider></Provider>);
    const title = await screen.findByRole("textbox", { name: /Judul/ });
    return { router, title };
}

const dialog = () => screen.findByRole("dialog", { name: "Buang isian tiket?" });

describe("ticket discard dialog (S2 D1, BR32)", () => {
    it("AC57: Batal with typed text asks 'Buang isian tiket?' and Buang drops the text and lands on the ticket list", async () => {
        const { router, title } = await openCreateForm();
        fireEvent.change(title, { target: { value: "VPN putus" } });
        fireEvent.click(screen.getByRole("button", { name: "Batal" }));
        const asked = await dialog();
        expect(asked.textContent).toContain("Isian yang belum dikirim akan hilang.");
        expect(router.state.location.pathname).toBe("/ticket/new");
        fireEvent.click(screen.getByRole("button", { name: "Buang" }));
        expect(await screen.findByRole("heading", { name: "Daftar Tiket Saya" })).toBeTruthy();
        expect(router.state.location.pathname).toBe("/ticket");
        expect(screen.queryByRole("textbox", { name: /Judul/ })).toBeNull();
    });

    it("AC57: a menu link with typed text asks the same question and Buang lands on the linked page", async () => {
        const { router, title } = await openCreateForm();
        fireEvent.change(title, { target: { value: "VPN putus" } });
        fireEvent.click(screen.getByRole("link", { name: "Profil Saya" }));
        await dialog();
        expect(router.state.location.pathname).toBe("/ticket/new");
        fireEvent.click(screen.getByRole("button", { name: "Buang" }));
        expect(await screen.findByRole("heading", { name: "Halaman Profil" })).toBeTruthy();
        expect(router.state.location.pathname).toBe("/me");
    });

    it("AC58: Batal in the dialog closes it, keeps the create page, and keeps the typed text", async () => {
        const { router, title } = await openCreateForm();
        fireEvent.change(title, { target: { value: "VPN putus" } });
        fireEvent.change(screen.getByRole("textbox", { name: /Deskripsi/ }), { target: { value: "Terputus tiap jam" } });
        fireEvent.click(screen.getByRole("button", { name: "Batal" }));
        const asked = await dialog();
        fireEvent.click(Array.from(asked.querySelectorAll("button")).find((button) => button.textContent === "Batal") as HTMLElement);
        await waitFor(() => expect(screen.queryByRole("dialog", { name: "Buang isian tiket?" })).toBeNull());
        expect(router.state.location.pathname).toBe("/ticket/new");
        expect(screen.getByRole("textbox", { name: /Judul/ })).toHaveProperty("value", "VPN putus");
        expect(screen.getByRole("textbox", { name: /Deskripsi/ })).toHaveProperty("value", "Terputus tiap jam");
    });

    it("AC57: with no typed text, Batal leaves at once and no question shows", async () => {
        const { router } = await openCreateForm();
        fireEvent.click(screen.getByRole("button", { name: "Batal" }));
        expect(await screen.findByRole("heading", { name: "Daftar Tiket Saya" })).toBeTruthy();
        expect(screen.queryByRole("dialog")).toBeNull();
        expect(router.state.location.pathname).toBe("/ticket");
    });
});
