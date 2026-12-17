/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ResponseNotificationDTO, ResponseNotificationListDTO } from "@ticketing/shared/ticket/notification/notification.schema";
import * as service from "@/features/ticket/notification/notification.service";
import { NOTIFICATION_KEY, notificationQueries } from "@/features/ticket/notification/notification.queries";
import {
  useActionNotificationRead,
  useActionNotificationSeen,
  useNotifications,
} from "@/features/ticket/notification/use.notification";

afterEach(() => {
  vi.restoreAllMocks();
});

function item(id: number, overrides: Partial<ResponseNotificationDTO> = {}): ResponseNotificationDTO {
  return {
    id,
    type: "ticket_created",
    audience: "it_admin",
    ticket: { number: id, title: `Tiket ${id}` },
    staff: null,
    priority: null,
    created_at: new Date("2026-12-16T03:00:00Z"),
    seen_at: null,
    read_at: null,
    ...overrides,
  };
}

function setup<T>(hook: () => T, seed?: ResponseNotificationListDTO) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  if (seed) qc.setQueryData(notificationQueries.list().queryKey, seed);
  const invalidate = vi.spyOn(qc, "invalidateQueries");
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
  return { qc, invalidate, ...renderHook(hook, { wrapper }) };
}

describe("useNotifications", () => {
  it("returns items and the unseen count from the service", async () => {
    vi.spyOn(service, "list").mockResolvedValue({ items: [item(2), item(1)], unseen_count: 2 });

    const { result } = setup(() => useNotifications());

    await waitFor(() => expect(result.current.unseenCount).toBe(2));
    expect(result.current.items.map((i) => i.id)).toEqual([2, 1]);
  });

  it("keeps the last count when a later poll fails", async () => {
    const list = vi.spyOn(service, "list").mockResolvedValueOnce({ items: [item(1)], unseen_count: 1 });
    const { result } = setup(() => useNotifications());
    await waitFor(() => expect(result.current.unseenCount).toBe(1));

    list.mockRejectedValue(new Error("down"));
    await act(async () => { await result.current.refetch(); });

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.unseenCount).toBe(1);
    expect(result.current.items.map((i) => i.id)).toEqual([1]);
  });
});

describe("useActionNotificationSeen", () => {
  it("sends up_to_id, zeroes the cached count, marks items up to the id seen, then invalidates the list", async () => {
    const markSeen = vi.spyOn(service, "markSeen").mockResolvedValue({ unseen_count: 0 });
    const { result, qc, invalidate } = setup(() => useActionNotificationSeen(), { items: [item(3), item(2), item(1, { seen_at: new Date("2026-12-16T01:00:00Z") })], unseen_count: 2 });

    await act(async () => { await result.current.mutateAsync({ up_to_id: 3 }); });

    expect(markSeen.mock.calls.map((c) => c[0])).toEqual([{ up_to_id: 3 }]);
    const cached = qc.getQueryData<ResponseNotificationListDTO>(notificationQueries.list().queryKey)!;
    expect(cached.unseen_count).toBe(0);
    expect(cached.items.every((i) => i.seen_at !== null)).toBe(true);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: [NOTIFICATION_KEY], type: "all" });
  });
});

describe("useActionNotificationRead", () => {
  it("replaces the cached item with the answer, lowers the count once, then invalidates", async () => {
    const answer = item(2, { seen_at: new Date("2026-12-16T04:00:00Z"), read_at: new Date("2026-12-16T04:00:00Z") });
    const markRead = vi.spyOn(service, "markRead").mockResolvedValue(answer);
    const { result, qc, invalidate } = setup(() => useActionNotificationRead(), { items: [item(2), item(1)], unseen_count: 2 });

    await act(async () => { await result.current.mutateAsync(2); });

    expect(markRead.mock.calls.map((c) => c[0])).toEqual([2]);
    const cached = qc.getQueryData<ResponseNotificationListDTO>(notificationQueries.list().queryKey)!;
    expect(cached.items[0]).toEqual(answer);
    expect(cached.unseen_count).toBe(1);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: [NOTIFICATION_KEY], type: "all" });
  });

  it("does not lower the count for an item that was already seen", async () => {
    const answer = item(2, { seen_at: new Date("2026-12-16T03:30:00Z"), read_at: new Date("2026-12-16T04:00:00Z") });
    vi.spyOn(service, "markRead").mockResolvedValue(answer);
    const { result, qc } = setup(() => useActionNotificationRead(), { items: [item(2, { seen_at: new Date("2026-12-16T03:30:00Z") })], unseen_count: 0 });

    await act(async () => { await result.current.mutateAsync(2); });

    expect(qc.getQueryData<ResponseNotificationListDTO>(notificationQueries.list().queryKey)!.unseen_count).toBe(0);
  });
});
