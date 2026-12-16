import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeSession } from "@/test/auth/session.fixture";

const { apiFetch } = vi.hoisted(() => ({ apiFetch: vi.fn() }));
vi.mock("@/lib/api", () => ({ apiFetch }));

import * as meService from "@/features/me/me.service";

beforeEach(() => {
  vi.clearAllMocks();
});

describe("me.service", () => {
  it("exports only the session read: Ticketing has no profile edit, password, or photo call", () => {
    expect(Object.keys(meService)).toEqual(["getSession"]);
  });

  it("getSession reads GET /me and returns the session identity", async () => {
    apiFetch.mockResolvedValue(makeSession());

    const result = await meService.getSession();

    expect(result).toEqual(makeSession());
    expect(apiFetch.mock.calls).toEqual([["/me"]]);
  });
});
