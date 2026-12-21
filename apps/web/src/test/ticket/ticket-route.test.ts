/** @vitest-environment jsdom */
import { QueryClient } from "@tanstack/react-query";
import { createMemoryHistory, createRouter } from "@tanstack/react-router";
import { createStore } from "jotai";
import { afterEach, describe, expect, it, vi } from "vitest";
import { routeTree } from "@/routeTree.gen";
import { currentUserAtom } from "@/features/auth/auth.store";
import * as service from "@/features/ticket/ticket.service";
import { ApiClientError } from "@/lib/api";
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

const K = PERMISSIONS.ticketing;

/** `requirePermission` redirects to `/`; the loader of the guarded route never runs. */
function expectRedirectedHome(router: ReturnType<typeof setup>) {
    expect(router.state.location.pathname).toBe("/");
}

describe("S5 assignment routes", () => {
    const admin = K.ticketReadAll;

    it("sends the assigned queue filters to the loader", async () => {
        const query = { view: "assigned", priority: "high", page: 2, take: 20 } as const;
        vi.mocked(service.assignments).mockResolvedValue({ items: [], total: 0, page: 2, take: 20, query });
        const router = setup("/ticket/assignment?view=assigned&priority=high&page=2&take=20", [admin]);
        await router.load();
        expect(router.state.matches.at(-1)?.status).toBe("success");
        expect(service.assignments).toHaveBeenCalledExactlyOnceWith(query);
    });

    it.each([
        ["take=10000", "take", 10000],
        ["view=bogus", "view", "bogus"],
        ["page=0", "page", 0],
    ] as const)("opens with the default for the invalid search %s and never sends the bad value (F3)", async (search, key, bad) => {
        vi.mocked(service.assignments).mockResolvedValue({ items: [], total: 0, page: 1, take: 20, query: { view: "assigned", page: 1, take: 20 } });
        const router = setup(`/ticket/assignment?${search}`, [admin]);
        await router.load();
        expect(router.state.matches.at(-1)?.status).toBe("success");
        expect(service.assignments).toHaveBeenCalledTimes(1);
        expect(vi.mocked(service.assignments).mock.calls[0]?.[0][key]).not.toBe(bad);
    });

    it("keeps the route open when the loader fails with a non-auth error", async () => {
        vi.mocked(service.assignments).mockRejectedValue(new ApiClientError(500, "Server error"));
        const router = setup("/ticket/assignment?view=assigned", [admin]);
        await router.load();
        expect(service.assignments).toHaveBeenCalledTimes(1);
        expect(router.state.location.pathname).toBe("/ticket/assignment");
        expect(router.state.matches.at(-1)?.status).toBe("success");
        expect(router.state.matches.at(-1)?.error).toBeUndefined();
    });

    it.each([401, 403])("surfaces a %i from the assignments service as a route error", async (status) => {
        vi.mocked(service.assignments).mockRejectedValue(new ApiClientError(status, "Denied"));
        const router = setup("/ticket/assignment", [admin]);
        await router.load();
        const match = router.state.matches.at(-1);
        expect(match?.status).toBe("error");
        expect(match?.error).toBeInstanceOf(ApiClientError);
        expect((match?.error as ApiClientError).status).toBe(status);
    });

    it.each([
        ["/ticket/assignment", [K.ticketReadOwn, K.ticketCreate, K.targetDefaultRead]],
        ["/ticket/target-default", [K.ticketReadOwn, K.ticketReadAll, K.targetDefaultManage]],
    ])("redirects a person without the key of %s before fetching data", async (path, permissions) => {
        const router = setup(path, permissions);
        await router.load();
        expectRedirectedHome(router);
        expect(service.assignments).not.toHaveBeenCalled();
    });

    it("lets target-default:read open the target default route", async () => {
        const router = setup("/ticket/target-default", [K.targetDefaultRead]);
        await router.load();
        expect(router.state.location.pathname).toBe("/ticket/target-default");
    });

    it("allows the system account to read the shared detail route", async () => {
        vi.mocked(service.detail).mockResolvedValue(makeTicket());
        const router = setup("/ticket/1087", [], true);
        await router.load();
        expect(router.state.matches.at(-1)?.status).toBe("success");
        expect(service.detail).toHaveBeenCalledExactlyOnceWith(1087);
    });

});

describe("S2 ticket routes", () => {
    it.each([
        ["/ticket", [K.ticketCreate, K.ticketReadAssigned, K.ticketWork]],
        ["/ticket/new", [K.ticketReadOwn, K.ticketReadAll]],
        ["/ticket/1087", [K.ticketCreate, K.ticketWork, K.ticketReplyOwn]],
    ])("redirects a person without the key of %s before calling the API", async (path, permissions) => {
        const router = setup(path, permissions);
        await router.load();
        expectRedirectedHome(router);
        expect(service.list).not.toHaveBeenCalled();
        expect(service.detail).not.toHaveBeenCalled();
    });

    it.each([K.ticketReadOwn, K.ticketReadAssigned, K.ticketReadAll])("opens the detail route with the read key %s", async (key) => {
        vi.mocked(service.detail).mockResolvedValue(makeTicket());
        const router = setup("/ticket/1087", [key]);
        await router.load();
        expect(router.state.matches.at(-1)?.status).toBe("success");
        expect(service.detail).toHaveBeenCalledExactlyOnceWith(1087);
    });

    // R3-2: the tab of /ticket/abc said "TKT-abc", a ticket that does not exist. A bad route param gets the not-found title.
    it.each(["/ticket/abc", "/ticket/0", "/ticket/1e3"])("titles the tab of %s as not found, never TKT-<param> (R3-2)", async (path) => {
        const router = setup(path, [K.ticketReadOwn]);
        await router.load();
        const titles = router.state.matches.flatMap((match) => (match.meta ?? []).flatMap((entry) => (entry && "title" in entry ? [String(entry.title)] : [])));
        expect(titles.at(-1)).toBe("Ticketing — Halaman Tidak Ditemukan");
        expect(titles.some((title) => title.includes("TKT-"))).toBe(false);
    });

    it("titles the tab of a good ticket number as TKT-<number>", async () => {
        vi.mocked(service.detail).mockResolvedValue(makeTicket());
        const router = setup("/ticket/1087", [K.ticketReadOwn]);
        await router.load();
        const titles = router.state.matches.flatMap((match) => (match.meta ?? []).flatMap((entry) => (entry && "title" in entry ? [String(entry.title)] : [])));
        expect(titles.at(-1)).toBe("Ticketing — TKT-1087");
    });

    it("passes the validated query to the list loader", async () => {
        const query = { search: "TKT-1087", status: "new" as const, page: 2, take: 20 };
        vi.mocked(service.list).mockResolvedValue({ items: [], total: 0, page: 2, take: 20, query });
        const router = setup("/ticket?search=TKT-1087&status=new&page=2&take=20", [K.ticketReadOwn]);
        await router.load();
        expect(service.list).toHaveBeenCalledExactlyOnceWith(query);
        expect(router.state.matches.at(-1)?.status).toBe("success");
    });

    it.each(["/ticket/abc", "/ticket/0", "/ticket/1e3"])("shows the not-found state for the bad ticket number in %s, without an API call (F3)", async (path) => {
        const router = setup(path, [K.ticketReadOwn]);
        await router.load();
        expect(router.state.matches.some((match) => match.status === "notFound")).toBe(true);
        expect(router.state.matches.some((match) => match.status === "error")).toBe(false);
        expect(service.detail).not.toHaveBeenCalled();
    });

    it("sets the tab title per route: the page name, and the ticket number for the detail (F4)", async () => {
        vi.mocked(service.detail).mockResolvedValue(makeTicket());
        vi.mocked(service.list).mockResolvedValue({ items: [], total: 0, page: 1, take: 20, query: { page: 1, take: 20 } });
        const detail = setup("/ticket/1087", [K.ticketReadOwn]);
        await detail.load();
        expect(detail.state.matches.at(-1)?.meta).toContainEqual({ title: "Ticketing — TKT-1087" });
        const list = setup("/ticket", [K.ticketReadOwn]);
        await list.load();
        expect(list.state.matches.at(-1)?.meta).toContainEqual({ title: "Ticketing — Tiket Saya" });
    });

    // QA r2: a person with a session and no Ticketing key sees Akses Ditolak, and the tab said "Dashboard".
    it("names the tab Akses Ditolak for a person with no Ticketing key", async () => {
        const router = setup("/", []);
        await router.load();
        expect(router.state.matches.at(-1)?.meta).toContainEqual({ title: "Ticketing — Akses Ditolak" });
        expect(router.state.matches.at(-1)?.meta).not.toContainEqual({ title: "Ticketing — Dashboard" });
    });

    it("names the tab Memuat, not Dashboard, while home resolves for a person who holds a key (dashboard BR1)", async () => {
        const router = setup("/", [], true); // an is_system account; home then opens Dasbor IT
        await router.load();
        expect(router.state.matches.at(-1)?.meta).toContainEqual({ title: "Ticketing — Memuat" });
        expect(router.state.matches.at(-1)?.meta).not.toContainEqual({ title: "Ticketing — Dashboard" });
    });

    it("opens the ticket list with the defaults for a typed bad search (F3)", async () => {
        vi.mocked(service.list).mockResolvedValue({ items: [], total: 0, page: 1, take: 20, query: { page: 1, take: 20 } });
        const router = setup("/ticket?page=0&take=abc&status=hack&search=4", [K.ticketReadOwn]);
        await router.load();
        expect(router.state.matches.at(-1)?.status).toBe("success");
        expect(vi.mocked(service.list).mock.calls[0]?.[0]).toMatchObject({ page: 1 });
    });

    it("opens the ticket list for a repeated page key and sends one valid page (F3)", async () => {
        vi.mocked(service.list).mockResolvedValue({ items: [], total: 0, page: 1, take: 20, query: { page: 1, take: 20 } });
        const router = setup("/ticket?page=1&page=2", [K.ticketReadOwn]);
        await router.load();
        expect(router.state.matches.at(-1)?.status).toBe("success");
        const sent = vi.mocked(service.list).mock.calls[0]?.[0];
        expect(Number.isInteger(sent?.page) && (sent?.page ?? 0) >= 1).toBe(true);
    });

    it("keeps the create route distinct from the numeric detail route", async () => {
        const permissions = [K.ticketCreate, K.ticketReadOwn];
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
