// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AnchorHTMLAttributes } from "react";
import { getDefaultStore } from "jotai";
import { SidebarNav } from "@/components/layout/sidebar-nav";
import { currentUserAtom } from "@/features/auth/auth.store";
import { makeSession } from "@/test/auth/session.fixture";
import { PERMISSIONS } from "@/shared/permissions";

type CounterAnswer = { my_tickets: number | null; worklist: number | null; assignment_queue: number | null };
const state = vi.hoisted(() => ({
    location: { pathname: "/", search: {} as Record<string, unknown> },
    permissions: [] as string[],
    counters: undefined as CounterAnswer | undefined,
    counterError: false,
    counterEnabled: [] as boolean[],
}));
vi.mock("@/features/ticket/summary/use.summary", () => ({
    useTicketCounters: (enabled: boolean) => {
        state.counterEnabled.push(enabled);
        return { data: enabled ? state.counters : undefined, isError: state.counterError };
    },
}));
vi.mock("@tanstack/react-router", () => ({
    useRouterState: ({ select }: { select: (router: { location: typeof state.location }) => unknown }) => select(state),
    Link: ({ to, onClick, ...props }: AnchorHTMLAttributes<HTMLAnchorElement> & { to: string }) => (
        <a href={to} {...props} onClick={(event) => { event.preventDefault(); onClick?.(event); }} />
    ),
}));
vi.mock("@/features/auth/use.permissions", () => ({
    usePermissions: () => ({ hasAny: (keys: string[]) => keys.some(key => state.permissions.includes(key)) }),
}));
/** Session of the shell. `state.permissions` mocks the effective keys that gate each entry. */
function signIn(keys: string[], isSystem = false) {
    getDefaultStore().set(currentUserAtom, makeSession({ permissions: keys, is_system: isSystem }));
}
afterEach(cleanup);
beforeEach(() => {
    state.location = { pathname: "/", search: {} };
    state.permissions = [];
    signIn([PERMISSIONS.ticketing.activityLogRead]);
    state.counters = undefined;
    state.counterError = false;
    state.counterEnabled = [];
});

const linkNames = () => screen.getAllByRole("link").map((link) => link.textContent);

describe("sidebar navigation", () => {
    it("shows no link to a user who may open nothing (dashboard AC1)", () => {
        render(<SidebarNav />);
        expect(screen.queryAllByRole("link")).toEqual([]);
    });

    it("shows only Tiket Saya to a person with ticket:read-own", () => {
        signIn([PERMISSIONS.ticketing.ticketReadOwn]);
        state.permissions = [PERMISSIONS.ticketing.ticketReadOwn];
        render(<SidebarNav />);
        expect(linkNames()).toEqual(["Tiket Saya"]);
    });

    it("shows Dasbor IT once and first for dashboard:read, before Penugasan Tiket (dashboard AC2, AC3)", () => {
        state.permissions = [PERMISSIONS.ticketing.ticketReadAll, PERMISSIONS.ticketing.dashboardRead];
        render(<SidebarNav />);
        expect(linkNames()).toEqual(["Dasbor IT", "Penugasan Tiket"]);
    });

    it("shows Log Aktivitas and Departemen for a user with both keys (AC7)", () => {
        state.permissions = [PERMISSIONS.ticketing.activityLogRead, PERMISSIONS.ticketing.departmentRead];
        render(<SidebarNav />);
        expect(linkNames()).toEqual(["Log Aktivitas", "Departemen"]);
        expect(screen.getByText("Administrasi")).toBeTruthy();
    });

    it("marks only the link of the current path as active", () => {
        state.permissions = [PERMISSIONS.ticketing.activityLogRead, PERMISSIONS.ticketing.departmentRead];
        state.location = { pathname: "/activity-log", search: {} };
        render(<SidebarNav />);
        const current = screen.getAllByRole("link").filter((link) => link.getAttribute("aria-current") === "page");
        expect(current.map((link) => link.getAttribute("href"))).toEqual(["/activity-log"]);
    });

    it("marks only Dasbor IT as current on /ticket/dashboard, not Tiket Saya", () => {
        state.permissions = [PERMISSIONS.ticketing.ticketReadOwn, PERMISSIONS.ticketing.dashboardRead];
        state.location = { pathname: "/ticket/dashboard", search: {} };
        render(<SidebarNav />);
        const current = screen.getAllByRole("link").filter((link) => link.getAttribute("aria-current") === "page");
        expect(current.map((link) => link.getAttribute("href"))).toEqual(["/ticket/dashboard"]);
    });

    it("shows the Pengaturan destination for department:read", () => {
        state.permissions = [PERMISSIONS.ticketing.departmentRead];
        render(<SidebarNav />);
        expect(linkNames()).toEqual(["Departemen"]);
        expect(screen.getByText("Pengaturan")).toBeTruthy();
    });

    describe("counters (S7)", () => {
        const own = PERMISSIONS.ticketing.ticketReadOwn;
        const all = PERMISSIONS.ticketing.ticketReadAll;

        it("shows the badge next to the entry and names the count (AC1, AC10)", () => {
            state.permissions = [own];
            state.counters = { my_tickets: 2, worklist: null, assignment_queue: null };
            render(<SidebarNav />);
            const link = screen.getByRole("link", { name: "Tiket Saya, 2 perlu ditindaklanjuti" });
            expect(link.textContent).toContain("Tiket Saya");
            expect(link.textContent).toContain("2");
        });

        it("shows no badge for 0 or for a null counter (BR1, BR8)", () => {
            state.permissions = [own, all];
            state.counters = { my_tickets: 0, worklist: null, assignment_queue: null };
            render(<SidebarNav />);
            expect(screen.getByRole("link", { name: "Tiket Saya" })).toBeTruthy();
            expect(screen.getByRole("link", { name: "Penugasan Tiket" })).toBeTruthy();
            expect(screen.queryByTestId("counter-badge")).toBeNull();
        });

        it("caps the badge at 99+ with its own accessible name (AC10)", () => {
            state.permissions = [all];
            state.counters = { my_tickets: null, worklist: null, assignment_queue: 100 };
            render(<SidebarNav />);
            const link = screen.getByRole("link", { name: "Penugasan Tiket, lebih dari 99 perlu ditindaklanjuti" });
            expect(link.textContent).toContain("99+");
        });

        it("shows the badge on the collapsed rail with the entry name in the accessible name", () => {
            state.permissions = [all];
            state.counters = { my_tickets: null, worklist: null, assignment_queue: 3 };
            render(<SidebarNav collapsed />);
            const link = screen.getByRole("link", { name: "Penugasan Tiket, 3 perlu ditindaklanjuti" });
            expect(link.textContent).toBe("3");
            expect(screen.getByTestId("counter-badge").hasAttribute("title")).toBe(false);
        });

        it("keeps the last value when a later load fails and shows no alert (AC11)", () => {
            state.permissions = [own];
            state.counters = { my_tickets: 4, worklist: null, assignment_queue: null };
            state.counterError = true;
            render(<SidebarNav />);
            expect(screen.getByRole("link", { name: "Tiket Saya, 4 perlu ditindaklanjuti" })).toBeTruthy();
            expect(screen.queryByRole("alert")).toBeNull();
        });

        it("asks for the counters only when the viewer sees a counter entry", () => {
            render(<SidebarNav />);
            expect(state.counterEnabled.every((enabled) => !enabled)).toBe(true);
            cleanup();
            state.counterEnabled = [];
            state.permissions = [PERMISSIONS.ticketing.ticketReadAssigned];
            render(<SidebarNav />);
            expect(state.counterEnabled.every(Boolean)).toBe(true);
        });

        it("shows no counter on Dasbor IT", () => {
            state.permissions = [PERMISSIONS.ticketing.dashboardRead];
            state.counters = { my_tickets: 1, worklist: 1, assignment_queue: 1 };
            render(<SidebarNav />);
            expect(screen.getByRole("link", { name: "Dasbor IT" })).toBeTruthy();
            expect(screen.queryByTestId("counter-badge")).toBeNull();
        });
    });

    it("keeps the group label out of the collapsed rail and calls onNavigate on a click", () => {
        const onNavigate = vi.fn();
        state.permissions = [PERMISSIONS.ticketing.activityLogRead];
        render(<SidebarNav collapsed onNavigate={onNavigate} />);
        expect(screen.queryByText("Administrasi")).toBeNull();
        fireEvent.click(screen.getByRole("link", { name: "Log Aktivitas" }));
        expect(onNavigate).toHaveBeenCalledOnce();
    });

    it("names a collapsed link without a counter without a title attribute", () => {
        state.permissions = [PERMISSIONS.ticketing.activityLogRead];
        render(<SidebarNav collapsed />);
        const link = screen.getByRole("link", { name: "Log Aktivitas" });
        expect(link.getAttribute("aria-label")).toBe("Log Aktivitas");
        expect(link.hasAttribute("title")).toBe(false);
    });
});
