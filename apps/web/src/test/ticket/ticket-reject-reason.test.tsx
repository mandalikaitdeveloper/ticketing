/** @vitest-environment jsdom */
// Scope: these tests prove the FE half of AC30, AC63, and AC67 (what Rina reads in the detail). The API half (A1 rejects, the status becomes
// `rejected`, the version rises) is backend-proven: docs/reviews/2026-12-16-ticket-assignment-be-security.md.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { Provider, createStore } from "jotai";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { currentUserAtom } from "@/features/auth/auth.store";
import * as replies from "@/features/ticket/reply/reply.service";
import { TicketDetailPage } from "@/features/ticket/components/ticket-detail-page";
import * as service from "@/features/ticket/ticket.service";
import { PERMISSIONS } from "@/shared/permissions";
import { makeSession } from "@/test/auth/session.fixture";
import { createdAt, makeTicket, stubFormObservers } from "./ticket.fixture";

vi.mock("@tanstack/react-router", async (importOriginal) => ({
    ...await importOriginal<typeof import("@tanstack/react-router")>(),
    Link: ({ to, children }: { to: string; children: ReactNode }) => <a href={to}>{children}</a>,
}));
vi.mock("@/features/ticket/ticket.service", () => ({
    detail: vi.fn(), changes: vi.fn(), edit: vi.fn(), cancel: vi.fn(), categories: vi.fn(),
}));
vi.mock("@/features/ticket/reply/reply.service", () => ({ list: vi.fn() }));

beforeEach(() => {
    stubFormObservers();
    vi.mocked(replies.list).mockResolvedValue({ items: [], total: 0, page: 1, take: 20, query: { page: 1, take: 20 } });
    vi.mocked(service.changes).mockResolvedValue({
        items: [{ type: "created", version: 1, created_at: createdAt, before: null, after: { status: "new" }, actor: { name: "Rina" } }],
        total: 1, page: 1, take: 20, query: { page: 1, take: 20 },
    });
    vi.mocked(service.categories).mockResolvedValue({ items: [] });
});
afterEach(() => { vi.resetAllMocks(); vi.unstubAllGlobals(); });

/** Rina, the requester: the own-ticket key only. */
function openAsRina(ticket: ReturnType<typeof makeTicket>) {
    vi.mocked(service.detail).mockResolvedValue(ticket);
    const store = createStore();
    store.set(currentUserAtom, makeSession({ permissions: [PERMISSIONS.ticketing.ticketReadOwn] }));
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return render(<Provider store={store}><QueryClientProvider client={client}>
        <TicketDetailPage number={1087} page={1} onHistoryPageChange={vi.fn()} />
    </QueryClientProvider></Provider>);
}

const section = async () => (await screen.findByRole("heading", { level: 2, name: "Alasan Penolakan" })).parentElement as HTMLElement;

describe("ticket assignment: the reason of a rejection on the detail (BR11, BR20)", () => {
    it.each([
        "<script>alert(1)</script>",
        "<img src=x onerror=alert(1)>",
        "<b>tebal</b> &amp; <a href=\"javascript:alert(1)\">klik</a>",
    ])("AC63: the reason %s shows as typed text and no element or script is made from it", async (reason) => {
        const { container } = openAsRina(makeTicket({ status: "rejected", reject_reason: reason, allowed_actions: [] }));
        const box = await section();
        expect(box.querySelector("p")?.textContent).toBe(reason);
        // Text only: the paragraph has no child element, so no script, image, bold, or link came out of the reason.
        expect(box.querySelector("p")?.children).toHaveLength(0);
        expect(container.querySelector("script")).toBeNull();
    });

    it("AC30: Rina reads the reason 'Duplikat TKT-40' of the rejected ticket in the detail", async () => {
        openAsRina(makeTicket({ status: "rejected", reject_reason: "Duplikat TKT-40", allowed_actions: [], version: 2 }));
        const box = await section();
        expect(box.textContent).toContain("Duplikat TKT-40");
        expect(screen.getByText("Ditolak")).toBeTruthy();
    });

    it("AC67: an assigned ticket with no allowed action shows no cancel action to Rina", async () => {
        openAsRina(makeTicket({
            status: "in_progress", assignee: { id: "s1", name: "Sari" }, allowed_actions: [], priority: "high",
        }));
        await screen.findByRole("heading", { level: 1, name: /VPN gudang/ });
        expect(screen.queryByRole("button", { name: /Batalkan/ })).toBeNull();
        expect(screen.queryByRole("button", { name: /Ubah/ })).toBeNull();
    });

    it("AC67: after the rejection with a reason Rina reads the reason and still has no cancel action", async () => {
        openAsRina(makeTicket({
            status: "rejected", assignee: { id: "s1", name: "Sari" }, reject_reason: "Bukan masalah IT", allowed_actions: [], version: 3,
        }));
        const box = await section();
        expect(box.textContent).toContain("Bukan masalah IT");
        expect(screen.queryByRole("button", { name: /Batalkan/ })).toBeNull();
    });
});
