/** @vitest-environment jsdom */
import { QueryClient } from "@tanstack/react-query";
import { createMemoryHistory, createRouter } from "@tanstack/react-router";
import { createStore } from "jotai";
import { afterEach, describe, expect, it, vi } from "vitest";
import { routeTree } from "@/routeTree.gen";
import { currentUserAtom } from "@/features/auth/auth.store";
import * as service from "@/features/ticket/ticket.service";
import { PERMISSIONS } from "@/shared/permissions";
import { makeSession } from "@/test/auth/session.fixture";
import { makeTicket } from "./ticket.fixture";

vi.mock("@/features/auth/auth.guard", () => ({ bootstrapSession: vi.fn() }));
vi.mock("@/features/ticket/ticket.service", () => ({ list: vi.fn(), detail: vi.fn(), assignments: vi.fn() }));
afterEach(() => vi.clearAllMocks());

function setup(path: string, permissions: string[], is_system = false) {
    const store = createStore();
    store.set(currentUserAtom, makeSession({ permissions, is_system }));
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return createRouter({ routeTree, context: { store, queryClient }, history: createMemoryHistory({ initialEntries: [path] }) });
}

describe("S5 assignment routes", () => {
    const admin = PERMISSIONS.ticketing.roleItAdmin;

    it("sends the assigned queue filters to the loader", async () => {
        const query = { view: "assigned", priority: "high", page: 2, take: 20 } as const;
        vi.mocked(service.assignments).mockResolvedValue({ items: [], total: 0, page: 2, take: 20, query });
        const router = setup("/ticket/assignment?view=assigned&priority=high&page=2&take=20", [admin]);
        await router.load();
        expect(router.state.matches.at(-1)?.status).toBe("success");
        expect(service.assignments).toHaveBeenCalledExactlyOnceWith(query);
    });

    it.each(["/ticket/assignment", "/ticket/target-default"])("rejects a requester at %s before fetching data", async (path) => {
        const router = setup(path, [PERMISSIONS.ticketing.roleRequester]);
        await router.load();
        expect(router.state.matches.at(-1)?.error).toMatchObject({ status: 403 });
        expect(service.assignments).not.toHaveBeenCalled();
    });

    it("allows the system admin to read the shared detail route", async () => {
        vi.mocked(service.detail).mockResolvedValue(makeTicket());
        const router = setup("/ticket/1087", [], true);
        await router.load();
        expect(router.state.matches.at(-1)?.status).toBe("success");
        expect(service.detail).toHaveBeenCalledExactlyOnceWith(1087);
    });

});

describe("S2 ticket routes", () => {
    it.each(["/ticket", "/ticket/new", "/ticket/1087"])("blocks non-requesters before calling the API at %s", async (path) => {
        const router = setup(path, [PERMISSIONS.ticketing.roleRequester, PERMISSIONS.ticketing.roleItStaff]);
        await router.load();
        expect(router.state.matches.at(-1)?.error).toMatchObject({ status: 403 });
        expect(service.list).not.toHaveBeenCalled();
        expect(service.detail).not.toHaveBeenCalled();
    });

    it("passes the validated query to the list loader", async () => {
        const query = { search: "TKT-1087", status: "new" as const, page: 2, take: 20 };
        vi.mocked(service.list).mockResolvedValue({ items: [], total: 0, page: 2, take: 20, query });
        const router = setup("/ticket?search=TKT-1087&status=new&page=2&take=20", [PERMISSIONS.ticketing.roleRequester]);
        await router.load();
        expect(service.list).toHaveBeenCalledExactlyOnceWith(query);
        expect(router.state.matches.at(-1)?.status).toBe("success");
    });

    it("keeps the create route distinct from the numeric detail route", async () => {
        const permissions = [PERMISSIONS.ticketing.roleRequester];
        const create = setup("/ticket/new", permissions);
        await create.load();
        expect(create.state.matches.at(-1)?.routeId).toBe("/(application)/ticket/new");
        expect(service.detail).not.toHaveBeenCalled();

        vi.mocked(service.detail).mockResolvedValue(makeTicket());
        const detail = setup("/ticket/1087?page=2&reply_page=3", permissions);
        await detail.load();
        expect(detail.state.matches.at(-1)?.status).toBe("success");
        expect(detail.state.matches.at(-1)?.search).toMatchObject({ page: 2, reply_page: 3 });
        expect(service.detail).toHaveBeenCalledExactlyOnceWith(1087);
    });
});
