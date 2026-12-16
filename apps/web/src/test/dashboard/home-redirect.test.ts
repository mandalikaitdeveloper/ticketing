/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { createElement } from "react";
import { describe, expect, it, vi } from "vitest";
import { Route } from "@/app/(application)/index";
import { meQueries } from "@/features/me/me.queries";
import { makeSession } from "@/test/auth/session.fixture";

const navigate = vi.hoisted(() => vi.fn());
vi.mock("@tanstack/react-router", async (importOriginal) => ({
    ...await importOriginal<typeof import("@tanstack/react-router")>(),
    Navigate: (options: unknown) => { navigate(options); return null; },
}));

describe("Ticketing home", () => {
    it.each([
        { role: "requester" }, { role: "it_staff" }, { role: "it_admin" }, { is_system: true },
    ] as const)("routes session %o to its landing screen", (identity) => {
        navigate.mockClear();
        const client = new QueryClient();
        const session = makeSession(identity);
        client.setQueryData(meQueries.session().queryKey, session);
        const Home = Route.options.component!;
        render(createElement(QueryClientProvider, { client, children: createElement(Home) }));
        if (session.role === "requester") {
            expect(navigate).toHaveBeenCalledWith({ to: "/ticket", replace: true });
            expect(screen.queryByRole("heading", { name: "Dashboard" })).toBeNull();
        } else if (session.role === "it_admin") {
            expect(navigate).toHaveBeenCalledWith({
                to: "/ticket/assignment", replace: true, search: { view: "unassigned", page: 1, take: 20 },
            });
            expect(screen.queryByRole("heading", { name: "Dashboard" })).toBeNull();
        } else {
            expect(navigate).not.toHaveBeenCalled();
            expect(screen.getByRole("heading", { name: "Dashboard" })).toBeTruthy();
        }
    });
});
