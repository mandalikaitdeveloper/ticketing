import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/api", () => ({ apiFetch: vi.fn() }));

import { ME_KEY, meQueries } from "@/features/me/me.queries";

describe("meQueries", () => {
  it("nests the session key under the feature root key", () => {
    expect(meQueries.session().queryKey).toEqual([ME_KEY, "session"]);
  });

  it("never refetches the session inside one login: the identity is a token snapshot", () => {
    expect(meQueries.session().staleTime).toBe(Infinity);
  });
});
