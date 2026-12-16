/** @vitest-environment jsdom */
import { fireEvent, render, screen } from "@testing-library/react";
import { createStore, Provider } from "jotai";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Route } from "@/app/(application)/route";
import { currentUserAtom } from "@/features/auth/auth.store";
import { makeSession } from "@/test/auth/session.fixture";

const logout = vi.hoisted(() => ({ mutate: vi.fn(), isPending: false, isSuccess: false }));
vi.mock("@/features/auth/use.auth", () => ({ useActionAuth: () => ({ logout }) }));
afterEach(() => vi.clearAllMocks());

describe("application shell without a Ticketing role", () => {
    it("shows the access message and logout without mounting the menu", () => {
        const store = createStore();
        store.set(currentUserAtom, makeSession({ role: null }));
        const Shell = Route.options.component!;
        render(<Provider store={store}><Shell /></Provider>);

        expect(screen.getByRole("heading", { name: "Akses Ditolak" })).toBeTruthy();
        expect(screen.getByText(/Hubungi admin ERP/)).toBeTruthy();
        expect(screen.queryByRole("navigation")).toBeNull();
        fireEvent.click(screen.getByRole("button", { name: "Keluar" }));
        expect(logout.mutate).toHaveBeenCalledOnce();
    });
});
