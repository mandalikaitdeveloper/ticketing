// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createStore, Provider } from "jotai";
import { DropdownMenu, DropdownMenuContent } from "@/components/ui/dropdown-menu";
import { LogoutMenuItem } from "@/components/layout/logout-menu-item";
import { hasUnsavedFormTextAtom } from "@/lib/unsaved-form";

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

function renderItem(hasText = false) {
    const store = createStore();
    store.set(hasUnsavedFormTextAtom, hasText);
    render(
        <Provider store={store}>
            <DropdownMenu open>
                <DropdownMenuContent>
                    <LogoutMenuItem />
                </DropdownMenuContent>
            </DropdownMenu>
        </Provider>,
    );
    return store;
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

    it("preserves the draft on Batal and waits for confirmation before logout", async () => {
        const store = renderItem(true);
        fireEvent.click(screen.getByRole("menuitem", { name: "Keluar" }));
        const dialog = await screen.findByRole("dialog", { name: "Keluar dari Ticketing?" });
        expect(state.mutate).not.toHaveBeenCalled();
        fireEvent.click(within(dialog).getByRole("button", { name: "Batal" }));
        await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
        expect(store.get(hasUnsavedFormTextAtom)).toBe(true);
        fireEvent.click(screen.getByRole("menuitem", { name: "Keluar" }));
        fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Keluar" }));
        await waitFor(() => expect(state.mutate).toHaveBeenCalledOnce());
    });

    it("stays busy after success until the browser leaves", () => {
        state.isSuccess = true;
        renderItem();

        expect(screen.getByRole("menuitem", { name: "Keluar..." }).getAttribute("aria-disabled")).toBe("true");
    });
});
