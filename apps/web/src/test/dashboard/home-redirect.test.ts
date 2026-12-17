/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Route } from "@/app/(application)/index";
import { meQueries } from "@/features/me/me.queries";
import { PERMISSIONS } from "@/shared/permissions";
import { makeSession } from "@/test/auth/session.fixture";

const K = PERMISSIONS.ticketing;
const navigate = vi.hoisted(() => vi.fn());
vi.mock("@tanstack/react-router", async (importOriginal) => ({
    ...await importOriginal<typeof import("@tanstack/react-router")>(),
    Navigate: (options: unknown) => { navigate(options); return null; },
}));
afterEach(() => { cleanup(); navigate.mockClear(); });

function renderHome(session: ReturnType<typeof makeSession> | null) {
    const client = new QueryClient();
    if (session) client.setQueryData(meQueries.session().queryKey, session);
    const Home = Route.options.component!;
    render(createElement(QueryClientProvider, { client, children: createElement(Home) }));
}

// ui.md → Home page by keys (BR12, AC16): the first matching row decides.
describe("Ticketing home", () => {
    it("sends ticket:read-all to Penugasan tiket, before the other read keys", () => {
        renderHome(makeSession({ permissions: [K.ticketReadOwn, K.ticketReadAssigned, K.ticketReadAll] }));
        expect(navigate).toHaveBeenCalledExactlyOnceWith({
            to: "/ticket/assignment", replace: true, search: { view: "unassigned", page: 1, take: 20 },
        });
        expect(screen.queryByRole("heading", { name: "Dashboard" })).toBeNull();
    });

    it("sends ticket:read-own to Tiket saya", () => {
        renderHome(makeSession({ permissions: [K.ticketCreate, K.ticketReadOwn] }));
        expect(navigate).toHaveBeenCalledExactlyOnceWith({ to: "/ticket", replace: true });
        expect(screen.queryByRole("heading", { name: "Dashboard" })).toBeNull();
    });

    it("sends ticket:read-assigned to Antrean saya with its default search (AC70)", () => {
        renderHome(makeSession({ permissions: [K.ticketReadOwn, K.ticketReadAssigned] }));
        expect(navigate).toHaveBeenCalledExactlyOnceWith({
            to: "/ticket/worklist", replace: true, search: { tab: "active", page: 1, take: 20 },
        });
        expect(screen.queryByRole("heading", { name: "Dashboard" })).toBeNull();
    });

    it.each([
        ["another Ticketing key", makeSession({ permissions: [K.holidayRead] })],
        ["is_system without a key", makeSession({ is_system: true })],
    ])("shows the dashboard for %s", (_label, session) => {
        renderHome(session);
        expect(navigate).not.toHaveBeenCalled();
        expect(screen.getByRole("heading", { name: "Dashboard" })).toBeTruthy();
    });

    it("shows a loading state, without a redirect, while /me is not loaded", () => {
        renderHome(null);
        expect(navigate).not.toHaveBeenCalled();
        expect(screen.queryByRole("heading", { name: "Dashboard" })).toBeNull();
        expect(screen.getByRole("status", { name: "Memuat" })).toBeTruthy();
    });
});
