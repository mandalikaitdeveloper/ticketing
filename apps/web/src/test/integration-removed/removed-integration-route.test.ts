/** @vitest-environment jsdom */
import { QueryClient } from "@tanstack/react-query";
import { createMemoryHistory, createRouter } from "@tanstack/react-router";
import { createStore } from "jotai";
import { describe, expect, it, vi } from "vitest";
import { routeTree } from "@/routeTree.gen";
import { currentUserAtom } from "@/features/auth/auth.store";
import { makeSession } from "@/test/auth/session.fixture";

vi.mock("@/features/auth/auth.guard", () => ({ bootstrapSession: vi.fn() }));

function setup(path: string) {
    const store = createStore();
    store.set(currentUserAtom, makeSession({ permissions: [], is_system: true }));
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return createRouter({ routeTree, context: { store, queryClient }, history: createMemoryHistory({ initialEntries: [path] }) });
}

// docs/plans/2026-12-21-remove-integration-api.md → BR2, AC5: the removed screen has no route, so only the root matches
// and the router renders its `defaultNotFoundComponent` (`src/router.tsx`).
describe("removed integration screen", () => {
    it.each(["/integration-client", "/integration-client/example_client"])("matches no route for %s, even for a system account (AC5)", async (path) => {
        const router = setup(path);
        await router.load();
        expect(router.state.matches.map((match) => match.routeId)).toEqual(["__root__"]);
    });

    it("still matches a kept screen, so the check above can fail", async () => {
        const router = setup("/category");
        await router.load();
        expect(router.state.matches.map((match) => match.routeId)).toContain("/(application)/category/");
    });
});
