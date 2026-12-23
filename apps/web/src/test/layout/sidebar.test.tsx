// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { Sidebar } from "@/components/layout/sidebar";

vi.mock("@/features/auth/use.auth", () => ({ useAuthQuery: () => ({ user: { name: "Mikael" } }) }));
vi.mock("@/components/layout/sidebar-nav", () => ({ SidebarNav: () => null }));
vi.mock("@/components/layout/account-menu-items", () => ({ AccountMenuItems: () => null }));
vi.mock("@/components/layout/logout-menu-item", () => ({ LogoutMenuItem: () => null }));

afterEach(cleanup);

it("names the collapsed account chip Akun", () => {
    render(<Sidebar collapsed onSearch={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Akun" })).toBeTruthy();
});
