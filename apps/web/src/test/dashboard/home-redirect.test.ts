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
    it.each(["requester", "it_staff", "it_admin"] as const)("routes a %s session to its landing screen", (role) => {
        navigate.mockClear();
        const client = new QueryClient();
        client.setQueryData(meQueries.session().queryKey, makeSession({ role }));
        const Home = Route.options.component!;
        render(createElement(QueryClientProvider, { client, children: createElement(Home) }));
        if (role === "requester") {
            expect(navigate).toHaveBeenCalledWith({ to: "/ticket", replace: true });
            expect(screen.queryByRole("heading", { name: "Dashboard" })).toBeNull();
        } else {
            expect(navigate).not.toHaveBeenCalled();
            expect(screen.getByRole("heading", { name: "Dashboard" })).toBeTruthy();
        }
    });
});
