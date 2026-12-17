import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/api", () => ({ apiFetch: vi.fn() }));

import {
  NOTIFICATION_KEY,
  NOTIFICATION_POLL_MS,
  notificationQueries,
} from "@/features/ticket/notification/notification.queries";

describe("notificationQueries", () => {
  it("has one list key under the feature root key", () => {
    expect(notificationQueries.list().queryKey).toEqual([NOTIFICATION_KEY, "list"]);
  });

  it("polls every 60 000 ms and pauses while the tab is hidden (AC36, BR17)", () => {
    const options = notificationQueries.list();
    expect(NOTIFICATION_POLL_MS).toBe(60_000);
    expect(options.refetchInterval).toBe(60_000);
    expect(options.refetchIntervalInBackground).toBe(false);
  });

  it("refetches when the tab is visible again and never serves a stale list", () => {
    const options = notificationQueries.list();
    expect(options.refetchOnWindowFocus).toBe("always");
    expect(options.staleTime).toBe(0);
  });
});
