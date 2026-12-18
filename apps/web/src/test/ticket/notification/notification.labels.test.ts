import { describe, expect, it } from "vitest";
import { NOTIFICATION_TYPE } from "@ticketing/shared/enums";
import type { ResponseNotificationDTO } from "@ticketing/shared/ticket/notification/notification.schema";
import {
  formatNotificationTime,
  notificationHref,
  notificationText,
} from "@/features/ticket/notification/notification.labels";

function item(overrides: Partial<ResponseNotificationDTO> = {}): ResponseNotificationDTO {
  return {
    id: 1,
    type: "ticket_created",
    audience: "it_admin",
    ticket: { number: 4, title: "Printer lantai 2 mati" },
    staff: null,
    priority: null,
    created_at: new Date("2026-12-16T03:00:00Z"),
    seen_at: null,
    read_at: null,
    ...overrides,
  };
}

const BUDI = { id: "p1", name: "Budi" };

// [type, audience, staff, priority, expected line 1] — every row of ui.md → Event text.
const CASES: Array<[ResponseNotificationDTO["type"], ResponseNotificationDTO["audience"], typeof BUDI | null, ResponseNotificationDTO["priority"], string]> = [
  ["ticket_created", "it_admin", null, null, "Tiket baru TKT-4 masuk"],
  ["ticket_cancelled", "it_admin", null, null, "TKT-4 dibatalkan pemohon"],
  ["ticket_rejected", "requester", null, null, "TKT-4 ditolak tim IT"],
  ["ticket_rejected", "assignee", null, null, "TKT-4 yang ditugaskan kepada Anda ditolak"],
  ["ticket_assigned", "requester", BUDI, null, "TKT-4 ditugaskan ke Budi"],
  ["ticket_assigned", "assignee", null, null, "TKT-4 ditugaskan kepada Anda"],
  ["ticket_reassigned", "requester", BUDI, null, "TKT-4 dialihkan ke Budi"],
  ["ticket_reassigned", "assignee", null, null, "TKT-4 dialihkan kepada Anda"],
  ["ticket_reassigned", "previous_assignee", null, null, "TKT-4 dialihkan ke staf lain"],
  ["work_started", "requester", null, null, "Pengerjaan TKT-4 dimulai"],
  ["info_requested", "requester", null, null, "Tim IT meminta informasi untuk TKT-4"],
  ["requester_replied", "assignee", null, null, "Pemohon membalas TKT-4"],
  ["requester_replied", "it_admin", null, null, "Pemohon membalas TKT-4"],
  ["it_replied", "requester", null, null, "Tim IT membalas TKT-4"],
  ["it_replied", "assignee", null, null, "Admin IT membalas TKT-4"],
  ["target_missed", "assignee", null, null, "Target TKT-4 terlewati"],
  ["target_missed", "it_admin", null, null, "Target TKT-4 terlewati"],
  ["ticket_resolved", "requester", null, null, "TKT-4 selesai. Periksa hasilnya"],
  ["ticket_reopened", "assignee", null, null, "TKT-4 dibuka kembali: masih bermasalah"],
  ["ticket_reopened", "it_admin", null, null, "TKT-4 dibuka kembali: masih bermasalah"],
  ["ticket_closed", "requester", null, null, "TKT-4 ditutup"],
  ["ticket_closed", "assignee", null, null, "TKT-4 ditutup"],
  ["priority_reminder", "requester", null, null, "Jawab TKT-4 agar prioritasnya tidak turun"],
  ["priority_dropped", "requester", null, "high", "Prioritas TKT-4 turun menjadi Tinggi"],
  ["priority_dropped", "assignee", null, "medium", "Prioritas TKT-4 turun menjadi Sedang"],
  ["priority_dropped", "it_admin", null, "low", "Prioritas TKT-4 turun menjadi Rendah"],
  ["ticket_closed_no_response", "requester", null, null, "TKT-4 ditutup tanpa tanggapan"],
  ["ticket_closed_no_response", "assignee", null, null, "TKT-4 ditutup tanpa tanggapan"],
  // AC101: the two helper notices.
  ["ticket_helper_added", "helper", null, null, "Anda ditambahkan sebagai pendamping TKT-4"],
  ["ticket_helper_removed", "helper", null, null, "Anda dilepas dari TKT-4"],
];

describe("notificationText", () => {
  it.each(CASES)("%s for %s gives its ui.md line (AC33)", (type, audience, staff, priority, expected) => {
    expect(notificationText(item({ type, audience, staff, priority }))).toBe(expected);
  });

  it("gives the fallback for a pair that ui.md does not list", () => {
    expect(notificationText(item({ type: "ticket_closed", audience: "it_admin" }))).toBe("Ada pembaruan pada TKT-4");
  });

  it("gives the fallback for an unknown type from a newer API", () => {
    const unknown = { ...item(), type: "brand_new" } as unknown as ResponseNotificationDTO;
    expect(notificationText(unknown)).toBe("Ada pembaruan pada TKT-4");
  });

  it("gives the fallback when priority is null on a priority_dropped item (BR23)", () => {
    expect(notificationText(item({ type: "priority_dropped", audience: "requester", priority: null }))).toBe("Ada pembaruan pada TKT-4");
  });

  it("gives the fallback when staff is missing on an assigned item for the requester", () => {
    expect(notificationText(item({ type: "ticket_assigned", audience: "requester", staff: null }))).toBe("Ada pembaruan pada TKT-4");
  });

  it("covers every shared type with at least one listed pair or the fallback, never an empty line", () => {
    for (const type of NOTIFICATION_TYPE) {
      expect(notificationText(item({ type })).length).toBeGreaterThan(0);
    }
  });

  it("returns plain text: a name with markup is kept as typed, not escaped or parsed (BR19)", () => {
    const text = notificationText(item({ type: "ticket_assigned", audience: "requester", staff: { id: "p", name: "<b>Budi</b>" } }));
    expect(text).toBe("TKT-4 ditugaskan ke <b>Budi</b>");
  });

  it("holds no HTML tag in any listed line", () => {
    for (const [type, audience, staff, priority] of CASES) {
      expect(notificationText(item({ type, audience, staff, priority }))).not.toMatch(/<[a-z/][^>]*>/i);
    }
  });
});

describe("notificationHref", () => {
  it("links requester, assignee, and it_admin to /ticket/{n} (AC35)", () => {
    expect(notificationHref(item({ audience: "requester", ticket: { number: 12, title: "x" } }))).toBe("/ticket/12");
    expect(notificationHref(item({ audience: "assignee", ticket: { number: 12, title: "x" } }))).toBe("/ticket/12");
    expect(notificationHref(item({ audience: "it_admin", ticket: { number: 12, title: "x" } }))).toBe("/ticket/12");
  });

  it("links previous_assignee to Antrean Saya of S6 (AC35, N8)", () => {
    expect(notificationHref(item({ audience: "previous_assignee" }))).toBe("/ticket/worklist");
  });

  it("AC101: an added helper opens the ticket, a removed helper opens Antrean Saya", () => {
    expect(notificationHref(item({ type: "ticket_helper_added", audience: "helper", ticket: { number: 12, title: "x" } }))).toBe("/ticket/12");
    expect(notificationHref(item({ type: "ticket_helper_removed", audience: "helper", ticket: { number: 12, title: "x" } }))).toBe("/ticket/worklist");
  });
});

describe("formatNotificationTime", () => {
  it("formats in Asia/Jakarta as '16 Des 2026, 10.00' (AC33)", () => {
    expect(formatNotificationTime(new Date("2026-12-16T03:00:00Z"))).toBe("16 Des 2026, 10.00");
  });

  it("uses Jakarta time across midnight UTC", () => {
    expect(formatNotificationTime(new Date("2026-12-15T17:05:00Z"))).toBe("16 Des 2026, 00.05");
  });

  it("formats the ISO string that the API sends: apiFetch returns JSON text, not a Date", () => {
    const wire = JSON.parse(JSON.stringify({ created_at: new Date("2026-12-16T03:00:00Z") })).created_at;
    expect(typeof wire).toBe("string");
    expect(formatNotificationTime(wire)).toBe("16 Des 2026, 10.00");
  });
});
