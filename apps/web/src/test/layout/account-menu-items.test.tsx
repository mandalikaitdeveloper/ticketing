// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AnchorHTMLAttributes } from "react";
import { DropdownMenu, DropdownMenuContent } from "@/components/ui/dropdown-menu";
import { AccountMenuItems } from "@/components/layout/account-menu-items";
import { PERMISSIONS } from "@/shared/permissions";
import { makeSession } from "@/test/auth/session.fixture";

const state = vi.hoisted(() => ({ permissions: [] as string[], me: undefined as unknown }));
vi.mock("@/features/me/use.me", () => ({ useMe: () => ({ data: state.me }) }));
vi.mock("@tanstack/react-router", () => ({
    Link: ({ to, ...props }: AnchorHTMLAttributes<HTMLAnchorElement> & { to: string }) => <a href={to} {...props} />,
}));
vi.mock("@/features/auth/use.permissions", () => ({
    usePermissions: () => ({
        has: (key: string) => state.permissions.includes(key),
        hasAny: (keys: string[]) => keys.some((key) => state.permissions.includes(key)),
        hasAll: (keys: string[]) => keys.every((key) => state.permissions.includes(key)),
    }),
}));
afterEach(cleanup);
beforeEach(() => { state.permissions = []; state.me = makeSession({ erp_web_url: "https://erp.example" }); });

function renderMenu() {
    render(
        <DropdownMenu open>
            <DropdownMenuContent>
                <AccountMenuItems />
            </DropdownMenuContent>
        </DropdownMenu>,
    );
}

describe("account menu items", () => {
    it("lists Profil, then Buka ERP", () => {
        renderMenu();
        expect(screen.getAllByRole("menuitem").map((item) => item.textContent)).toEqual(["Profil", "Buka ERP"]);
        expect(screen.getByRole("menuitem", { name: "Profil" }).getAttribute("href")).toBe("/me");
    });

    it("opens ERP in the same tab", () => {
        renderMenu();
        const link = screen.getByRole("menuitem", { name: "Buka ERP" });
        expect(link.getAttribute("href")).toBe("https://erp.example");
        expect(link.getAttribute("target")).toBeNull();
    });

    it.each(["javascript:alert(1)", "not a url", "ftp://erp.example"])("hides Buka ERP for the unusable URL %s", (url) => {
        state.me = makeSession({ erp_web_url: url });
        renderMenu();
        expect(screen.queryByRole("menuitem", { name: "Buka ERP" })).toBeNull();
    });

    it("hides Buka ERP while the session is not loaded", () => {
        state.me = undefined;
        renderMenu();
        expect(screen.getAllByRole("menuitem").map((item) => item.textContent)).toEqual(["Profil"]);
    });

    it("adds no permission-gated item for a user who holds permissions", () => {
        state.permissions = [PERMISSIONS.ticketing.activityLogRead, PERMISSIONS.ticketing.integrationRead];
        renderMenu();
        expect(screen.getAllByRole("menuitem")).toHaveLength(2);
    });
});
