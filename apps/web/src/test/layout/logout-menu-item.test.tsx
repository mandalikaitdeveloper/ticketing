// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DropdownMenu, DropdownMenuContent } from "@/components/ui/dropdown-menu";
import { LogoutMenuItem } from "@/components/layout/logout-menu-item";

const state = vi.hoisted(() => ({ mutate: vi.fn(), isPending: false, isSuccess: false }));
vi.mock("@/features/auth/use.auth", () => ({
    useActionAuth: () => ({ logout: state }),
}));

beforeEach(() => {
    state.mutate = vi.fn();
    state.isPending = false;
    state.isSuccess = false;
});
afterEach(cleanup);

function renderItem() {
    render(
        <DropdownMenu open>
            <DropdownMenuContent>
                <LogoutMenuItem />
            </DropdownMenuContent>
        </DropdownMenu>,
    );
}

describe("LogoutMenuItem", () => {
    it("starts the logout without a confirmation when the user chooses Keluar (AC24)", () => {
        renderItem();

        fireEvent.click(screen.getByRole("menuitem", { name: "Keluar" }));

        expect(state.mutate).toHaveBeenCalledTimes(1);
        expect(screen.queryByRole("alertdialog")).toBeNull();
        expect(screen.queryByRole("dialog")).toBeNull();
    });

    it("is busy while the request runs", () => {
        state.isPending = true;
        renderItem();

        const item = screen.getByRole("menuitem", { name: "Keluar..." });
        expect(item.getAttribute("aria-disabled")).toBe("true");
    });

    it("stays busy after success until the browser leaves", () => {
        state.isSuccess = true;
        renderItem();

        expect(screen.getByRole("menuitem", { name: "Keluar..." }).getAttribute("aria-disabled")).toBe("true");
    });
});
