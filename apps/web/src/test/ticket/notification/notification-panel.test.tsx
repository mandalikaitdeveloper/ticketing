// @vitest-environment jsdom
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { ResponseNotificationDTO } from "@ticketing/shared/ticket/notification/notification.schema";
import { NotificationPanel } from "@/features/ticket/notification/components/notification-panel";

function item(id: number, overrides: Partial<ResponseNotificationDTO> = {}): ResponseNotificationDTO {
    return {
        id, type: "ticket_created", audience: "it_admin", ticket: { number: id, title: `Tiket ${id}` },
        staff: null, priority: null, created_at: new Date("2026-12-16T03:00:00Z"), seen_at: null, read_at: null, ...overrides,
    };
}

const base = { items: [] as ResponseNotificationDTO[], isLoading: false, showError: false, onRetry: vi.fn(), onSelect: vi.fn() };

describe("NotificationPanel", () => {
    it("shows 20 items in the given order with no pager (AC32)", () => {
        const items = Array.from({ length: 20 }, (_, i) => item(20 - i));
        render(<NotificationPanel {...base} items={items} />);

        const rows = screen.getAllByRole("button");
        expect(rows).toHaveLength(20);
        expect(rows[0]!.textContent).toContain("Tiket baru TKT-20 masuk");
        expect(rows[19]!.textContent).toContain("Tiket baru TKT-1 masuk");
        expect(screen.queryByText(/muat lebih|lihat semua/i)).toBeNull();
    });

    it("shows line 1, the title, and the Jakarta time (AC33, AC34)", () => {
        render(<NotificationPanel {...base} items={[item(4, { type: "ticket_assigned", audience: "requester", staff: { id: "p", name: "Budi" }, ticket: { number: 4, title: "Printer lantai 2 mati" } })]} />);

        const row = screen.getByRole("button");
        expect(within(row).getByText("TKT-4 ditugaskan ke Budi")).toBeTruthy();
        expect(within(row).getByText("Printer lantai 2 mati").className).toContain("truncate");
        expect(within(row).getByText("16 Des 2026, 10.00")).toBeTruthy();
    });

    it("marks an unread item bold with a dot and a read item plain", () => {
        const read = new Date("2026-12-16T04:00:00Z");
        render(<NotificationPanel {...base} items={[item(2), item(1, { read_at: read, seen_at: read })]} />);

        const [unread, done] = screen.getAllByRole("button");
        expect(within(unread!).getByText("Tiket baru TKT-2 masuk").className).toContain("font-semibold");
        expect(within(unread!).getByTestId("unread-dot")).toBeTruthy();
        expect(within(done!).getByText("Tiket baru TKT-1 masuk").className).not.toContain("font-semibold");
        expect(within(done!).queryByTestId("unread-dot")).toBeNull();
    });

    it("shows a <script> title as text, never as markup (AC38, AB3)", () => {
        render(<NotificationPanel {...base} items={[item(1, { ticket: { number: 1, title: "<script>alert(1)</script>" } })]} />);

        expect(screen.getByText("<script>alert(1)</script>")).toBeTruthy();
        expect(document.querySelector("script")).toBeNull();
    });

    it("shows the empty state with no action", () => {
        render(<NotificationPanel {...base} />);

        expect(screen.getByText("Belum ada notifikasi")).toBeTruthy();
        expect(screen.getByText("Kejadian baru pada tiket Anda tampil di sini.")).toBeTruthy();
        expect(screen.queryByRole("button")).toBeNull();
    });

    it("shows three skeleton rows while loading", () => {
        render(<NotificationPanel {...base} isLoading />);

        expect(document.querySelectorAll("[data-slot='skeleton-row']")).toHaveLength(3);
        expect(screen.queryByText("Belum ada notifikasi")).toBeNull();
    });

    it("shows the error Alert with Coba Lagi that retries", () => {
        const onRetry = vi.fn();
        render(<NotificationPanel {...base} showError onRetry={onRetry} />);

        expect(screen.getByRole("alert").textContent).toContain("Notifikasi gagal dimuat. Coba lagi beberapa saat lagi.");
        fireEvent.click(screen.getByRole("button", { name: "Coba Lagi" }));
        expect(onRetry).toHaveBeenCalledOnce();
    });

    it("passes the clicked item to onSelect", () => {
        const onSelect = vi.fn();
        const target = item(3);
        render(<NotificationPanel {...base} items={[target]} onSelect={onSelect} />);

        fireEvent.click(screen.getByRole("button"));

        expect(onSelect).toHaveBeenCalledWith(target);
    });
});
