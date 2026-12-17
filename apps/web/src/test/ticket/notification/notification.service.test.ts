import { beforeEach, describe, expect, it, vi } from "vitest";

const { apiFetch } = vi.hoisted(() => ({ apiFetch: vi.fn() }));
vi.mock("@/lib/api", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/lib/api")>()), apiFetch }));

import { ApiClientError } from "@/lib/api";
import * as notificationService from "@/features/ticket/notification/notification.service";

beforeEach(() => {
  vi.clearAllMocks();
});

describe("notification.service", () => {
  it("exports only list, markSeen, and markRead", () => {
    expect(Object.keys(notificationService).sort()).toEqual(["list", "markRead", "markSeen"]);
  });

  it("list reads GET /notifications with no query", async () => {
    apiFetch.mockResolvedValue({ items: [], unseen_count: 0 });

    const result = await notificationService.list();

    expect(result).toEqual({ items: [], unseen_count: 0 });
    expect(apiFetch.mock.calls).toEqual([["/notifications"]]);
  });

  it("markSeen sends only up_to_id (FS09: no time, no person id)", async () => {
    apiFetch.mockResolvedValue({ unseen_count: 1 });

    const result = await notificationService.markSeen({ up_to_id: 42 });

    expect(result).toEqual({ unseen_count: 1 });
    expect(apiFetch.mock.calls).toEqual([["/notifications/seen", { method: "POST", json: { up_to_id: 42 } }]]);
  });

  it("markRead sends POST /notifications/:id/read with no body", async () => {
    apiFetch.mockResolvedValue({ id: 7 });

    await notificationService.markRead(7);

    expect(apiFetch.mock.calls).toEqual([["/notifications/7/read", { method: "POST" }]]);
  });

  it("lets ApiClientError 403 and 404 reach the caller", async () => {
    apiFetch.mockRejectedValueOnce(new ApiClientError(403, "Forbidden"));
    apiFetch.mockRejectedValueOnce(new ApiClientError(404, "Not found"));

    await expect(notificationService.list()).rejects.toMatchObject({ name: "ApiClientError", status: 403 });
    await expect(notificationService.markRead(9)).rejects.toMatchObject({ name: "ApiClientError", status: 404 });
  });
});
