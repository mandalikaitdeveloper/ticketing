/** @vitest-environment jsdom */
import { QueryClient } from "@tanstack/react-query";
import { createMemoryHistory, createRouter } from "@tanstack/react-router";
import { createStore } from "jotai";
import { afterEach, describe, expect, it, vi } from "vitest";
import { routeTree } from "@/routeTree.gen";
import { currentUserAtom } from "@/features/auth/auth.store";
import { PERMISSIONS } from "@/shared/permissions";
import { makeSession } from "@/test/auth/session.fixture";

vi.mock("@/features/auth/auth.guard", () => ({ bootstrapSession: vi.fn() }));
afterEach(() => vi.clearAllMocks());

function setup(permissions: string[], is_system = false) {
    const store = createStore();
    store.set(currentUserAtom, makeSession({ permissions, is_system }));
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return createRouter({
        routeTree, context: { store, queryClient },
        history: createMemoryHistory({ initialEntries: ["/ticket/dashboard"] }),
    });
}

const K = PERMISSIONS.ticketing;

describe("/ticket/dashboard guard (AC1, AC2, AC3, AC18, AC19)", () => {
    it("opens for dashboard:read", async () => {
        const router = setup([K.dashboardRead]);
        await router.load();
        expect(router.state.location.pathname).toBe("/ticket/dashboard");
    });

    it("opens for the system account (it holds every non-actor key)", async () => {
        const router = setup([K.dashboardRead], true);
        await router.load();
        expect(router.state.location.pathname).toBe("/ticket/dashboard");
    });

    it.each([
        ["an IT Staff", [K.ticketReadAssigned, K.ticketWork]],
        ["a Requester", [K.ticketReadOwn, K.ticketCreate]],
        ["an IT Admin without the dashboard key", [K.ticketReadAll, K.ticketAssign]],
    ])("redirects %s before any card request", async (_name, permissions) => {
        const router = setup(permissions);
        await router.load();
        expect(router.state.location.pathname).toBe("/");
    });
});
