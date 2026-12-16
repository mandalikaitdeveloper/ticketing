// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AnchorHTMLAttributes } from "react";
import { Topbar } from "@/components/layout/topbar";
import { Route } from "@/app/(application)/route";
import { makeSession } from "@/test/auth/session.fixture";

globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
Element.prototype.scrollIntoView ??= () => {};

vi.mock("@tanstack/react-router", async importOriginal => ({
    ...await importOriginal<typeof import("@tanstack/react-router")>(),
    useRouterState: ({ select }: { select: (router: { location: { pathname: string; search: object }; status: string }) => unknown }) =>
        select({ location: { pathname: "/", search: {} }, status: "idle" }),
    useNavigate: () => vi.fn(),
    Outlet: () => <input aria-label="Page field" />,
    Link: ({ to, ...props }: AnchorHTMLAttributes<HTMLAnchorElement> & { to: string }) => <a href={to} {...props} />,
}));
vi.mock("@/features/auth/use.auth", () => ({
    useAuthQuery: () => ({ user: null }),
    useActionAuth: () => ({ logout: { mutate: vi.fn(), isPending: false } }),
}));
vi.mock("@/features/auth/use.permissions", () => ({ usePermissions: () => ({ hasAny: () => false }) }));
vi.mock("@/components/layout/sidebar", () => ({ Sidebar: () => <div>Sidebar</div> }));
vi.mock("@/features/me/use.me", () => ({ useMe: () => ({ data: makeSession({ erp_web_url: "https://erp.example" }) }) }));

beforeEach(() => { localStorage.clear(); });

describe("topbar navigation", () => {
    it("keeps navigation controls in the topbar without a search trigger", () => {
        const onMenuClick = vi.fn();
        const onToggleSidebar = vi.fn();
        render(<Topbar onMenuClick={onMenuClick} onToggleSidebar={onToggleSidebar} />);
        expect(screen.queryByRole("button", { name: "Cari menu" })).toBeNull();
        fireEvent.click(screen.getByRole("button", { name: "Buka menu navigasi" }));
        fireEvent.click(screen.getByRole("button", { name: "Ciutkan sidebar" }));
        expect(onMenuClick).toHaveBeenCalledOnce();
        expect(onToggleSidebar).toHaveBeenCalledOnce();
    });

    it("preserves Ctrl+B, editing protection, and one search instance in the shell", () => {
        const Shell = Route.options.component!;
        const view = render(<Shell />);
        fireEvent.keyDown(window, { key: "b", ctrlKey: true });
        expect(screen.getByRole("button", { name: "Perluas sidebar" })).toBeTruthy();
        expect(localStorage.getItem("ticketing.sidebar.collapsed")).toBe("1");
        fireEvent.keyDown(screen.getByRole("textbox", { name: "Page field" }), { key: "b", ctrlKey: true });
        expect(screen.getByRole("button", { name: "Perluas sidebar" })).toBeTruthy();
        fireEvent.keyDown(window, { key: "B", metaKey: true });
        expect(screen.getByRole("button", { name: "Ciutkan sidebar" })).toBeTruthy();
        fireEvent.keyDown(window, { key: "k", ctrlKey: true });
        const input = screen.getByRole("combobox", { name: "Cari menu" });
        fireEvent.keyDown(input, { key: "b", ctrlKey: true });
        expect(localStorage.getItem("ticketing.sidebar.collapsed")).toBe("0");
        expect(screen.getAllByRole("dialog")).toHaveLength(1);
        view.unmount();
        expect(fireEvent.keyDown(window, { key: "b", ctrlKey: true })).toBe(true);
        expect(fireEvent.keyDown(window, { key: "k", ctrlKey: true })).toBe(true);
    });

    it("lists the account menu as Profil, Buka ERP, then Keluar (T34)", () => {
        render(<Topbar />);

        fireEvent.keyDown(screen.getByRole("button", { name: "Akun" }), { key: "Enter" });

        expect(screen.getAllByRole("menuitem").map((item) => item.textContent)).toEqual(["Profil", "Buka ERP", "Keluar"]);
    });
});
