/** @vitest-environment jsdom */
import { QueryClient } from "@tanstack/react-query";
import { createMemoryHistory, createRouter } from "@tanstack/react-router";
import { createStore } from "jotai";
import { describe, expect, it } from "vitest";
import { routeTree } from "@/routeTree.gen";

describe("auth routes", () => {
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: ["/"] }),
    context: { queryClient: new QueryClient(), store: createStore() },
  });

  it("has no /login route: the router falls back to the not-found page", () => {
    expect(Object.keys(router.routesByPath)).not.toContain("/login");
    expect(Object.keys(router.routesById)).not.toContain("/(auth)/login");
  });

  it("serves the SSO result pages under /auth", () => {
    expect(Object.keys(router.routesByPath)).toEqual(
      expect.arrayContaining(["/auth/signed-out", "/auth/sso-error"]),
    );
  });
});
