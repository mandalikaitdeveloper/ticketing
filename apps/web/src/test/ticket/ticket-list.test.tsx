/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { Provider, createStore } from "jotai";
import { afterEach, describe, expect, it, vi } from "vitest";
import { currentUserAtom } from "@/features/auth/auth.store";
import { PERMISSIONS } from "@/shared/permissions";
import { makeSession } from "@/test/auth/session.fixture";
import type { ReactNode } from "react";
import type { QueryTicketDTO } from "@ticketing/shared/ticket/ticket.schema";
import { TicketList } from "@/features/ticket/components";
import * as service from "@/features/ticket/ticket.service";
import { ApiClientError } from "@/lib/api";
import { makeTicket } from "./ticket.fixture";

const router = vi.hoisted(() => ({ search: vi.fn(), navigate: vi.fn() }));
vi.mock("@tanstack/react-router", async (importOriginal) => ({
    ...await importOriginal<typeof import("@tanstack/react-router")>(),
    Link: ({ to, children }: { to: string; children: ReactNode }) => <a href={to}>{children}</a>,
    useSearch: router.search,
    useNavigate: () => router.navigate,
}));
vi.mock("@/features/ticket/ticket.service", () => ({ list: vi.fn() }));
afterEach(() => vi.resetAllMocks());

function setup(query: QueryTicketDTO, permissions: string[] = []) {
    router.search.mockReturnValue(query);
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const store = createStore();
    store.set(currentUserAtom, makeSession({ permissions }));
    render(<Provider store={store}><QueryClientProvider client={client}><TicketList /></QueryClientProvider></Provider>);
}

const defaults = { page: 1, take: 20 };

// rbac ui.md → Buttons that gate by a key: Buat Tiket needs ticket:create.
describe("Buat Tiket gate", () => {
    it.each([
        [[PERMISSIONS.ticketing.ticketReadOwn, PERMISSIONS.ticketing.ticketCreate], 2],
        [[PERMISSIONS.ticketing.ticketReadOwn], 0],
    ])("with keys %j shows %i Buat Tiket link(s) on an empty list", async (permissions, count) => {
        vi.mocked(service.list).mockResolvedValueOnce({ ...defaults, total: 0, query: defaults, items: [] });
        setup(defaults, permissions);
        await screen.findByText("Belum ada tiket");
        expect(screen.queryAllByRole("link", { name: "Buat Tiket" })).toHaveLength(count);
    });
});

describe("Tiket Saya list", () => {
    it("shows the number, status, fallback priority, and Jakarta update time", async () => {
        vi.mocked(service.list).mockResolvedValueOnce({ ...defaults, total: 1, query: defaults, items: [makeTicket()] });
        setup(defaults);
        expect(await screen.findAllByText("TKT-1087")).not.toHaveLength(0);
        expect(screen.getAllByText("Baru")).not.toHaveLength(0);
        expect(screen.getByText("Belum ditetapkan")).toBeTruthy();
        expect(screen.getByText("–")).toBeTruthy();
        expect(screen.getByText(/10[.:]00/)).toBeTruthy();
    });

    it.each([[undefined, "Belum ada tiket"], ["tidak cocok", "Tiket tidak ditemukan"]])(
        "says why the list is empty for search=%s", async (search, message) => {
            const query = { ...defaults, search };
            vi.mocked(service.list).mockResolvedValueOnce({ ...defaults, total: 0, query, items: [] });
            setup(query);
            expect(await screen.findByText(message)).toBeTruthy();
            if (search) {
                fireEvent.click(screen.getByRole("button", { name: "Atur Ulang" }));
                expect(router.navigate.mock.lastCall?.[0].search(query)).toMatchObject({ search: undefined, page: 1 });
            }
        },
    );

    it("retries a load error with the current filters", async () => {
        const query = { ...defaults, status: "new" } as const;
        vi.mocked(service.list).mockRejectedValueOnce(new ApiClientError(500, "Debug information"))
            .mockResolvedValueOnce({ ...defaults, total: 0, query, items: [] });
        setup(query);
        await screen.findByText("Tiket tidak dapat dimuat");
        fireEvent.click(screen.getByRole("button", { name: "Coba lagi" }));
        await screen.findByText("Tiket tidak ditemukan");
        expect(vi.mocked(service.list).mock.calls).toEqual([[query], [query]]);
    });
});
