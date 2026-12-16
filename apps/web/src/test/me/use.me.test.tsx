/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import * as meService from "@/features/me/me.service";
import { useMe, useMeRole } from "@/features/me/use.me";
import { makeSession } from "@/test/auth/session.fixture";

afterEach(() => {
  vi.restoreAllMocks();
});

function setup<Result>(hook: () => Result) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  );
  return renderHook(hook, { wrapper });
}

describe("useMe", () => {
  it("returns the session identity from the service", async () => {
    const getSession = vi.spyOn(meService, "getSession").mockResolvedValue(makeSession());

    const { result } = setup(useMe);

    await waitFor(() => expect(result.current.data).toEqual(makeSession()));
    expect(getSession).toHaveBeenCalledTimes(1);
  });
});

describe("useMeRole", () => {
  it.each(["requester", "it_staff", "it_admin", null] as const)("reads %s from the session", async (role) => {
    vi.spyOn(meService, "getSession").mockResolvedValue(makeSession({ role }));

    const { result } = setup(useMeRole);

    await waitFor(() => expect(result.current).toBe(role));
  });
});
