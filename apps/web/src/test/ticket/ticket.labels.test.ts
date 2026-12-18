import { describe, expect, it } from "vitest";
import { TICKET_CHANGE_TYPE, TICKET_REPLY_KIND, TICKET_STATUS, TICKET_TYPE } from "@ticketing/shared/enums";
import { TICKET_TARGET_MARK, TICKET_WORKLIST_TABS } from "@ticketing/shared/ticket/ticket.schema";
import {
    assigneeWithHelpers, closeWaitText, formatPlannedStart, helperNames, formatWaitMoment, PLANNED_START_UNSET, TICKET_CHANGE_LABELS, TICKET_REPLY_KIND_LABELS, TICKET_STATUS_LABELS,
    TICKET_TARGET_MARK_LABELS, TICKET_TYPE_LABELS, TICKET_WORKLIST_TAB_LABELS, ticketNote, ticketNumber,
} from "@/features/ticket/ticket.labels";
import { makeTicket } from "./ticket.fixture";

it("maps the locked ticket enums and formats the identifier", () => {
    expect(Object.keys(TICKET_STATUS_LABELS)).toEqual([...TICKET_STATUS]);
    expect(Object.keys(TICKET_TYPE_LABELS)).toEqual([...TICKET_TYPE]);
    expect(Object.keys(TICKET_CHANGE_LABELS)).toEqual([...TICKET_CHANGE_TYPE]);
    expect(ticketNumber(42)).toBe("TKT-42");
});

it("ticket BR35, AC69: names the five request types for software work", () => {
    expect(TICKET_TYPE_LABELS).toEqual({
        incident: "Error Sistem", service: "Permintaan Perubahan", access: "Permintaan Akses", project: "Pengembangan Baru", procurement: "Pengadaan",
    });
});

describe("history labels (docs/DESIGN.md DS-W02: event and history labels use sentence case)", () => {
    it("capitalizes only the first word of every history label", () => {
        for (const [type, label] of Object.entries(TICKET_CHANGE_LABELS)) {
            const [, ...rest] = label.split(" ");
            const capitalized = rest.filter((word) => word[0] !== word[0]?.toLowerCase());
            expect(capitalized, `${type}: "${label}"`).toEqual([]);
        }
    });

    it("names the two reclassification rows in sentence case", () => {
        expect(TICKET_CHANGE_LABELS.reclassified).toBe("Jenis dan kategori diubah");
        expect(TICKET_CHANGE_LABELS.reprioritized).toBe("Prioritas dan target diubah");
    });
});

describe("S6 and S10 labels", () => {
    it("maps the reply kinds, the target marks, and the worklist tabs (work ui.md)", () => {
        expect(Object.keys(TICKET_REPLY_KIND_LABELS)).toEqual([...TICKET_REPLY_KIND]);
        expect(TICKET_REPLY_KIND_LABELS).toEqual({
            reply: "Balasan", question: "Pertanyaan", solution: "Solusi", explanation: "Penjelasan Masih Bermasalah",
        });
        expect(Object.keys(TICKET_TARGET_MARK_LABELS)).toEqual([...TICKET_TARGET_MARK]);
        expect(TICKET_TARGET_MARK_LABELS).toEqual({ overdue: "Lewat target", on_time: "Tepat waktu" });
        expect(Object.keys(TICKET_WORKLIST_TAB_LABELS)).toEqual([...TICKET_WORKLIST_TABS]);
        expect(TICKET_WORKLIST_TAB_LABELS).toEqual({ active: "Aktif", to_close: "Perlu Ditutup", history: "Riwayat" });
    });

    it("writes a wait moment in Asia/Jakarta with the weekday (AC51, AC55)", () => {
        const moment = new Date("2027-01-18T03:00:00Z");
        expect(formatWaitMoment(moment)).toBe("Senin, 18 Jan 2027, 10.00");
        expect(closeWaitText(moment)).toBe("Dapat ditutup mulai Senin, 18 Jan 2027, 10.00");
    });
});

describe("planned start text (assignment BR34, AC91)", () => {
    it("writes the planned start in Asia/Jakarta with the weekday, like the other moments of the detail", () => {
        expect(formatPlannedStart(new Date("2027-01-12T06:00:00Z"))).toBe("Selasa, 12 Jan 2027, 13.00");
        expect(formatPlannedStart("2027-01-12T06:00:00.000Z")).toBe("Selasa, 12 Jan 2027, 13.00");
    });

    it("says Belum ditetapkan for an older assignment without a start and never invents one", () => {
        expect(PLANNED_START_UNSET).toBe("Belum ditetapkan");
        expect(formatPlannedStart(null)).toBe("Belum ditetapkan");
    });
});

describe("ticketNote (next-actor message)", () => {
    const base = { assignee: { id: "s1", name: "Sari" } };
    it("keeps the S5 texts for new, rejected, and cancelled", () => {
        expect(ticketNote(makeTicket(), false)).toBeUndefined();
        expect(ticketNote(makeTicket({ ...base }), false)).toBe("Ditugaskan ke Sari. Menunggu pekerjaan dimulai.");
        expect(ticketNote(makeTicket({ status: "cancelled" }), false)).toBe("Tiket dibatalkan. Tidak ada tindakan lanjutan.");
        expect(ticketNote(makeTicket({ status: "rejected" }), false)).toBe("Tiket ditolak. Tidak ada tindakan lanjutan.");
    });

    it("says who works in in_progress", () => {
        expect(ticketNote(makeTicket({ ...base, status: "in_progress" }), true)).toBe("Sedang dikerjakan oleh Sari.");
    });

    it("tells the Requester and IT who waits in waiting_requester (AC16, AC26)", () => {
        const waiting = makeTicket({ ...base, status: "waiting_requester", priority: "high" });
        expect(ticketNote(waiting, true)).toBe("Menunggu jawaban pemohon.");
        expect(ticketNote(waiting, false)).toBe("IT membutuhkan jawaban Anda.");
        const dropAt = new Date("2027-01-18T03:00:00Z");
        expect(ticketNote({ ...waiting, priority_drop_at: dropAt }, false)).toBe(
            "IT membutuhkan jawaban Anda. Jika belum ada tanggapan sampai 18 Jan 2027, 10.00, prioritas tiket akan turun.");
        expect(ticketNote({ ...waiting, priority: "low", priority_drop_at: null }, false)).toBe(
            "IT membutuhkan jawaban Anda. Tiket dapat ditutup jika tidak ada tanggapan.");
    });

    it("tells who acts in resolved and closed (AC19, AC20)", () => {
        const resolved = makeTicket({ ...base, status: "resolved" });
        expect(ticketNote(resolved, false)).toBe("Periksa solusinya. Pilih Masih Bermasalah jika masalah belum selesai.");
        expect(ticketNote(resolved, true)).toBe("Menunggu penutupan.");
        expect(ticketNote(makeTicket({ status: "closed" }), false)).toBe("Tiket ditutup. Tidak ada tindakan lanjutan.");
        expect(ticketNote(makeTicket({ status: "closed", close_reason: "Tidak ada jawaban" }), false)).toBe(
            "Tiket ditutup tanpa tanggapan. Tidak ada tindakan lanjutan.");
    });
});

describe("helper labels (AC102, AC105, AC106)", () => {
    const andi = { id: "a", name: "Andi" };
    const citra = { id: "c", name: "Citra" };
    const budi = { id: "b", name: "Budi" };

    it("lists the helper names in the order of the answer, and an empty list shows a dash", () => {
        expect(helperNames([andi, citra])).toBe("Andi, Citra");
        expect(helperNames([])).toBe("–");
    });

    it("AC106: shows the PIC with the number of helpers, and only the name without helpers", () => {
        expect(assigneeWithHelpers(budi, [andi, citra])).toBe("Budi +2");
        expect(assigneeWithHelpers(budi, [andi])).toBe("Budi +1");
        expect(assigneeWithHelpers(budi, [])).toBe("Budi");
        expect(assigneeWithHelpers(null, [])).toBe("–");
    });
});
