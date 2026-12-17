// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AnchorHTMLAttributes } from "react";
import { SidebarNav } from "@/components/layout/sidebar-nav";
import { PERMISSIONS } from "@/shared/permissions";

const state = vi.hoisted(() => ({ location: { pathname: "/", search: {} as Record<string, unknown> }, permissions: [] as string[] }));
vi.mock("@tanstack/react-router", () => ({
    useRouterState: ({ select }: { select: (router: { location: typeof state.location }) => unknown }) => select(state),
    Link: ({ to, onClick, ...props }: AnchorHTMLAttributes<HTMLAnchorElement> & { to: string }) => (
        <a href={to} {...props} onClick={(event) => { event.preventDefault(); onClick?.(event); }} />
    ),
}));
vi.mock("@/features/auth/use.permissions", () => ({
    usePermissions: () => ({ hasAny: (keys: string[]) => keys.some(key => state.permissions.includes(key)) }),
}));
afterEach(cleanup);
beforeEach(() => { state.location = { pathname: "/", search: {} }; state.permissions = []; });

const linkNames = () => screen.getAllByRole("link").map((link) => link.textContent);

describe("sidebar navigation", () => {
    it("shows only Dashboard to a user without permissions", () => {
        render(<SidebarNav />);
        expect(linkNames()).toEqual(["Dashboard"]);
    });

    it("shows Dashboard, Integrasi API, and Log Aktivitas for a user with both keys (AC7)", () => {
        state.permissions = [PERMISSIONS.ticketing.activityLogRead, PERMISSIONS.ticketing.integrationRead];
        render(<SidebarNav />);
        expect(linkNames()).toEqual(["Dashboard", "Integrasi API", "Log Aktivitas"]);
        expect(screen.getByText("Administrasi")).toBeTruthy();
    });

    it("marks only the link of the current path as active", () => {
        state.permissions = [PERMISSIONS.ticketing.activityLogRead, PERMISSIONS.ticketing.integrationRead];
        state.location = { pathname: "/activity-log", search: {} };
        render(<SidebarNav />);
        const current = screen.getAllByRole("link").filter((link) => link.getAttribute("aria-current") === "page");
        expect(current.map((link) => link.getAttribute("href"))).toEqual(["/activity-log"]);
    });

    it("shows the Pengaturan destination for department:read", () => {
        state.permissions = [PERMISSIONS.ticketing.departmentRead];
        render(<SidebarNav />);
        expect(linkNames()).toEqual(["Dashboard", "Departemen"]);
        expect(screen.getByText("Pengaturan")).toBeTruthy();
    });

    it("keeps the group label out of the collapsed rail and calls onNavigate on a click", () => {
        const onNavigate = vi.fn();
        state.permissions = [PERMISSIONS.ticketing.activityLogRead];
        render(<SidebarNav collapsed onNavigate={onNavigate} />);
        expect(screen.queryByText("Administrasi")).toBeNull();
        fireEvent.click(screen.getByRole("link", { name: "Log Aktivitas" }));
        expect(onNavigate).toHaveBeenCalledOnce();
    });
});
