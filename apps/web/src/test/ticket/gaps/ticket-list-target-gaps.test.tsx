/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { Provider, createStore } from "jotai";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { QueryTicketDTO } from "@ticketing/shared/ticket/ticket.schema";
import { currentUserAtom } from "@/features/auth/auth.store";
import { TicketList } from "@/features/ticket/components";
import * as service from "@/features/ticket/ticket.service";
import { PERMISSIONS } from "@/shared/permissions";
import { makeSession } from "@/test/auth/session.fixture";
import { makeTicket } from "../ticket.fixture";

const router = vi.hoisted(() => ({ search: vi.fn(), navigate: vi.fn() }));
vi.mock("@tanstack/react-router", async (importOriginal) => ({
    ...await importOriginal<typeof import("@tanstack/react-router")>(),
    Link: ({ to, children }: { to: string; children: ReactNode }) => <a href={to}>{children}</a>,
    useSearch: router.search,
    useNavigate: () => router.navigate,
}));
vi.mock("@/features/ticket/ticket.service", () => ({ list: vi.fn() }));
afterEach(() => vi.resetAllMocks());

const defaults: QueryTicketDTO = { page: 1, take: 20 };

describe("ticket assignment gaps: Rina's list", () => {
    it("AC59: the list shows Tinggi and 'Senin, 11 Jan 2027, 18.00' for an assigned ticket, with no control to change them", async () => {
        router.search.mockReturnValue(defaults);
        vi.mocked(service.list).mockResolvedValueOnce({
            ...defaults, total: 1, query: defaults,
            items: [makeTicket({
                status: "in_progress", assignee: { id: "s1", name: "Nina" }, priority: "high",
                // Monday 11 Jan 2027, 18:00 in Asia/Jakarta (UTC+7).
                target_at: new Date("2027-01-11T11:00:00Z"), allowed_actions: [],
            })],
        });
        const store = createStore();
        store.set(currentUserAtom, makeSession({ permissions: [PERMISSIONS.ticketing.ticketReadOwn] }));
        render(<Provider store={store}><QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><TicketList /></QueryClientProvider></Provider>);
        expect((await screen.findAllByText(/Tinggi/, { selector: "dd" })).length).toBeGreaterThan(0);
        expect(screen.getAllByText("Senin, 11 Jan 2027, 18.00").length).toBeGreaterThan(0);
        expect(screen.queryByRole("button", { name: /Ubah|Tugaskan|Alihkan/ })).toBeNull();
    });
});
