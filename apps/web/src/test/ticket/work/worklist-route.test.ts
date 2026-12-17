/** @vitest-environment jsdom */
import { QueryClient } from "@tanstack/react-query";
import { createMemoryHistory, createRouter } from "@tanstack/react-router";
import { createStore } from "jotai";
import { afterEach, describe, expect, it, vi } from "vitest";
import { routeTree } from "@/routeTree.gen";
import { currentUserAtom } from "@/features/auth/auth.store";
import * as service from "@/features/ticket/ticket.service";
import * as work from "@/features/ticket/work/work.service";
import { PERMISSIONS } from "@/shared/permissions";
import { makeSession } from "@/test/auth/session.fixture";
import { makeTicket } from "../ticket.fixture";

vi.mock("@/features/auth/auth.guard", () => ({ bootstrapSession: vi.fn() }));
vi.mock("@/features/ticket/ticket.service", () => ({ detail: vi.fn() }));
vi.mock("@/features/ticket/work/work.service", () => ({ worklist: vi.fn() }));
afterEach(() => vi.clearAllMocks());

const K = PERMISSIONS.ticketing;

function setup(path: string, permissions: string[], is_system = false) {
    const store = createStore();
    store.set(currentUserAtom, makeSession({ permissions, is_system }));
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return createRouter({ routeTree, context: { store, queryClient }, history: createMemoryHistory({ initialEntries: [path] }) });
}

describe("worklist route (AC3, AC5, AC70)", () => {
    it("passes the worklist query of the URL to the loader for a person with ticket:read-assigned", async () => {
        const query = { tab: "history", search: "vpn", status: "closed", priority: "high", page: 2, take: 20 } as const;
        vi.mocked(work.worklist).mockResolvedValue({ items: [], total: 0, page: 2, take: 20, query });
        const router = setup("/ticket/worklist?tab=history&search=vpn&status=closed&priority=high&page=2", [K.ticketReadAssigned]);
        await router.load();
        expect(router.state.location.pathname).toBe("/ticket/worklist");
        expect(work.worklist).toHaveBeenCalledExactlyOnceWith(query);
    });

    it("loads the default query for a bare URL", async () => {
        vi.mocked(work.worklist).mockResolvedValue({ items: [], total: 0, page: 1, take: 20, query: { tab: "active", page: 1, take: 20 } });
        const router = setup("/ticket/worklist", [K.ticketReadAssigned]);
        await router.load();
        expect(work.worklist).toHaveBeenCalledExactlyOnceWith({ tab: "active", page: 1, take: 20 });
    });

    it.each([
        ["a Requester", [K.ticketReadOwn, K.ticketCreate]],
        ["a person with only work keys", [K.ticketWork, K.ticketCloseAssigned, K.ticketReplyAssigned]],
        ["an IT Admin without read-assigned", [K.ticketReadAll]],
    ])("redirects %s home before any request", async (_label, permissions) => {
        const router = setup("/ticket/worklist", permissions);
        await router.load();
        expect(router.state.location.pathname).toBe("/");
        expect(work.worklist).not.toHaveBeenCalled();
    });

    it("redirects an is_system account without the key (the bypass is not a key)", async () => {
        const router = setup("/ticket/worklist", [], true);
        await router.load();
        expect(router.state.location.pathname).toBe("/");
        expect(work.worklist).not.toHaveBeenCalled();
    });

    it("refuses an unknown search key and a status that its tab does not take (AC5, D3)", async () => {
        const router = setup("/ticket/worklist?tab=to_close&status=new", [K.ticketReadAssigned]);
        await router.load();
        expect(work.worklist).not.toHaveBeenCalled();
        const unknown = setup("/ticket/worklist?sort=title", [K.ticketReadAssigned]);
        await unknown.load();
        expect(work.worklist).not.toHaveBeenCalled();
    });

    it("lets the assignee read the detail route with read-assigned alone (AC7, AC8)", async () => {
        vi.mocked(service.detail).mockResolvedValue(makeTicket());
        const router = setup("/ticket/1087", [K.ticketReadAssigned]);
        await router.load();
        expect(router.state.location.pathname).toBe("/ticket/1087");
        expect(service.detail).toHaveBeenCalledExactlyOnceWith(1087);
    });
});
