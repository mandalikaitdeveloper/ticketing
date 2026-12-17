// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ResponseNotificationDTO, ResponseNotificationListDTO } from "@ticketing/shared/ticket/notification/notification.schema";

globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };

const { list, markSeen, markRead, navigate } = vi.hoisted(() => ({
    list: vi.fn(), markSeen: vi.fn(), markRead: vi.fn(), navigate: vi.fn(),
}));
vi.mock("@/features/ticket/notification/notification.service", () => ({ list, markSeen, markRead }));
vi.mock("@tanstack/react-router", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@tanstack/react-router")>()),
    useNavigate: () => navigate,
}));

import { NotificationBell } from "@/features/ticket/notification/components/notification-bell";

function item(id: number, overrides: Partial<ResponseNotificationDTO> = {}): ResponseNotificationDTO {
    return {
        id, type: "ticket_created", audience: "it_admin", ticket: { number: id, title: `Tiket ${id}` },
        staff: null, priority: null, created_at: new Date("2026-12-16T03:00:00Z"), seen_at: null, read_at: null, ...overrides,
    };
}

function renderBell(data: ResponseNotificationListDTO | Error) {
    if (data instanceof Error) list.mockRejectedValue(data);
    else list.mockResolvedValue(data);
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return render(<QueryClientProvider client={qc}><NotificationBell /></QueryClientProvider>);
}

const bell = () => screen.getByRole("button", { name: /^Notifikasi/ });

beforeEach(() => {
    vi.clearAllMocks();
    markSeen.mockResolvedValue({ unseen_count: 0 });
    markRead.mockImplementation(async (id: number) => item(id, { seen_at: new Date(), read_at: new Date() }));
});

describe("notification bell with the wire shape of the API", () => {
    it("opens the panel when the dates are ISO strings, as apiFetch returns them", async () => {
        const wire = JSON.parse(JSON.stringify({ items: [item(1)], unseen_count: 1 })) as ResponseNotificationListDTO;
        expect(typeof wire.items[0]?.created_at).toBe("string");
        renderBell(wire);
        fireEvent.click(await screen.findByRole("button", { name: /^Notifikasi/ }));
        expect(await screen.findByText("16 Des 2026, 10.00")).toBeTruthy();
    });
});

describe("notification bell count (AC28)", () => {
    it("shows no number at 0 and a plain aria-label", async () => {
        renderBell({ items: [], unseen_count: 0 });
        await waitFor(() => expect(list).toHaveBeenCalled());
        expect(bell().getAttribute("aria-label")).toBe("Notifikasi");
        expect(screen.queryByText("0")).toBeNull();
    });

    it("shows the count and names it in the aria-label", async () => {
        renderBell({ items: [item(1)], unseen_count: 3 });
        expect(await screen.findByText("3")).toBeTruthy();
        expect(bell().getAttribute("aria-label")).toBe("Notifikasi, 3 belum dilihat");
    });

    it("shows 99+ at 120", async () => {
        renderBell({ items: [item(1)], unseen_count: 120 });
        expect(await screen.findByText("99+")).toBeTruthy();
        expect(bell().getAttribute("aria-label")).toBe("Notifikasi, 99+ belum dilihat");
    });
});

describe("notification panel open (AC29)", () => {
    it("sends seen with the largest id and the count shows 0", async () => {
        renderBell({ items: [item(5), item(9), item(2)], unseen_count: 3 });
        await screen.findByText("3");
        // The server answer after the seen request: the next list read has no unseen row.
        markSeen.mockImplementation(async () => {
            list.mockResolvedValue({ items: [item(5), item(9), item(2)], unseen_count: 0 });
            return { unseen_count: 0 };
        });

        fireEvent.click(bell());

        await waitFor(() => expect(markSeen.mock.calls.map((c) => c[0])).toEqual([{ up_to_id: 9 }]));
        await waitFor(() => expect(screen.queryByText("3")).toBeNull());
    });

    it("sends no seen call when the count is 0", async () => {
        renderBell({ items: [item(5, { seen_at: new Date() })], unseen_count: 0 });
        await waitFor(() => expect(list).toHaveBeenCalled());

        fireEvent.click(bell());
        await screen.findByRole("dialog");

        expect(markSeen).not.toHaveBeenCalled();
    });
});

describe("notification item click (AC31)", () => {
    it("sends read, then navigates, then closes the panel", async () => {
        renderBell({ items: [item(4, { type: "ticket_assigned", audience: "requester", staff: { id: "p", name: "Budi" } })], unseen_count: 1 });
        await screen.findByText("1");
        fireEvent.click(bell());

        fireEvent.click(await screen.findByRole("button", { name: /TKT-4 ditugaskan ke Budi/ }));

        await waitFor(() => expect(navigate).toHaveBeenCalledWith({ to: "/ticket/4" }));
        expect(markRead.mock.calls.map((c) => c[0])).toEqual([4]);
        expect(markRead.mock.invocationCallOrder[0]).toBeLessThan(navigate.mock.invocationCallOrder[0]!);
        await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    });

    it("sends no read for an item that is already read", async () => {
        const read = new Date("2026-12-16T04:00:00Z");
        renderBell({ items: [item(4, { seen_at: read, read_at: read })], unseen_count: 0 });
        await waitFor(() => expect(list).toHaveBeenCalled());
        fireEvent.click(bell());

        fireEvent.click(await screen.findByRole("button", { name: /Tiket baru TKT-4 masuk/ }));

        await waitFor(() => expect(navigate).toHaveBeenCalledWith({ to: "/ticket/4" }));
        expect(markRead).not.toHaveBeenCalled();
    });

    it("still navigates when the read request fails", async () => {
        markRead.mockRejectedValue(new Error("down"));
        renderBell({ items: [item(4)], unseen_count: 1 });
        await screen.findByText("1");
        fireEvent.click(bell());

        fireEvent.click(await screen.findByRole("button", { name: /Tiket baru TKT-4 masuk/ }));

        await waitFor(() => expect(navigate).toHaveBeenCalledWith({ to: "/ticket/4" }));
    });

    it("sends previous_assignee to Antrean Saya", async () => {
        renderBell({ items: [item(4, { type: "ticket_reassigned", audience: "previous_assignee" })], unseen_count: 0 });
        await waitFor(() => expect(list).toHaveBeenCalled());
        fireEvent.click(bell());

        fireEvent.click(await screen.findByRole("button", { name: /dialihkan ke staf lain/ }));

        await waitFor(() => expect(navigate).toHaveBeenCalledWith({ to: "/ticket/worklist" }));
    });
});

describe("a failed poll", () => {
    it("shows no count and no message on the bell when the first load fails", async () => {
        renderBell(new Error("down"));
        await waitFor(() => expect(list).toHaveBeenCalled());
        expect(bell().getAttribute("aria-label")).toBe("Notifikasi");
        expect(screen.queryByRole("alert")).toBeNull();
    });
});
