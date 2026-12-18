import type { TicketChangeTypeDTO, TicketPriorityDTO, TicketReplyKindDTO, TicketStatusDTO, TicketTypeDTO } from "@ticketing/shared/enums";
import type { ResponseTicketDTO, TICKET_TARGET_MARK, TICKET_WORKLIST_TABS } from "@ticketing/shared/ticket/ticket.schema";
import { ParseDate } from "@/lib/utils";

type TicketTargetMarkDTO = (typeof TICKET_TARGET_MARK)[number];
type TicketWorklistTabDTO = (typeof TICKET_WORKLIST_TABS)[number];

export const TICKET_STATUS_LABELS: Record<TicketStatusDTO, string> = {
    new: "Baru",
    in_progress: "Diproses",
    waiting_requester: "Menunggu Pemohon",
    resolved: "Selesai",
    closed: "Ditutup",
    rejected: "Ditolak",
    cancelled: "Dibatalkan",
};

/** The one label source of the request types for every screen, the calendar included (ticket BR35, BR37). */
export const TICKET_TYPE_LABELS: Record<TicketTypeDTO, string> = {
    incident: "Error Sistem",
    service: "Permintaan Perubahan",
    access: "Permintaan Akses",
    project: "Pengembangan Baru",
    procurement: "Pengadaan",
};

/** The helper names in the order of the answer, or a dash for an empty list (AC102, AC105). */
export const helperNames = (helpers: readonly { name: string }[]): string =>
    helpers.length ? helpers.map((helper) => helper.name).join(", ") : "–";

/** The PIC with the number of helpers: "Budi +2" (AC106). A dash without a PIC. */
export function assigneeWithHelpers(assignee: { name: string } | null, helpers: readonly unknown[]): string {
    if (!assignee) return "–";
    return helpers.length ? `${assignee.name} +${helpers.length}` : assignee.name;
}

export const TICKET_PRIORITY_LABELS: Record<TicketPriorityDTO, string> = {
    high: "Tinggi",
    medium: "Sedang",
    low: "Rendah",
};

export const TICKET_CHANGE_LABELS: Record<TicketChangeTypeDTO, string> = {
    created: "Dibuat",
    edited: "Diubah",
    cancelled: "Dibatalkan",
    replied: "Dibalas",
    reply_deleted: "Balasan dihapus",
    attachment_deleted: "Lampiran dihapus",
    assigned: "Ditugaskan",
    reassigned: "Dialihkan",
    rejected: "Ditolak",
    reclassified: "Jenis dan kategori diubah",
    reprioritized: "Prioritas dan target diubah",
    started: "Mulai diproses",
    info_requested: "Informasi diminta",
    answered: "Informasi diterima",
    resolved: "Selesai",
    reopened: "Dibuka kembali",
    closed: "Ditutup",
    priority_dropped: "Prioritas turun otomatis",
    closed_no_response: "Ditutup tanpa tanggapan",
};

export const TICKET_REPLY_KIND_LABELS: Record<TicketReplyKindDTO, string> = {
    reply: "Balasan",
    question: "Pertanyaan",
    solution: "Solusi",
    explanation: "Penjelasan Masih Bermasalah",
};

export const TICKET_TARGET_MARK_LABELS: Record<TicketTargetMarkDTO, string> = {
    overdue: "Lewat target",
    on_time: "Tepat waktu",
};

export const TICKET_WORKLIST_TAB_LABELS: Record<TicketWorklistTabDTO, string> = {
    active: "Aktif",
    to_close: "Perlu Ditutup",
    history: "Riwayat",
};

export const ticketNumber = (number: number) => `TKT-${number}`;

/** "Senin, 18 Jan 2027, 10.00" in Asia/Jakarta: the moment in a helper text (work ui.md → Elements). */
export function formatWaitMoment(moment: Date | string): string {
    const weekday = new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", weekday: "long" }).format(new Date(moment));
    return `${weekday}, ${ParseDate(moment)}`;
}

/** The text of a start that an older assignment never had. The web never invents one (assignment BR34, AC91). */
export const PLANNED_START_UNSET = "Belum ditetapkan";
export const formatPlannedStart = (moment: Date | string | null): string => (moment ? formatWaitMoment(moment) : PLANNED_START_UNSET);

/** Helper text of a close control that the server still refuses (BR22). The web compares no time (S10 BR24). */
export const closeWaitText = (moment: Date | string): string => `Dapat ditutup mulai ${formatWaitMoment(moment)}`;

/**
 * Next-actor message of the detail (work ui.md → Next-actor message, automation ui.md). `itViewer` is true for a
 * person who reads tickets as IT. The texts come from the status, the priority, and the moments of the answer.
 */
export function ticketNote(ticket: Pick<ResponseTicketDTO, "status" | "assignee" | "priority" | "priority_drop_at" | "close_reason">,
    itViewer: boolean): string | undefined {
    switch (ticket.status) {
        case "new": return ticket.assignee ? `Ditugaskan ke ${ticket.assignee.name}. Menunggu pekerjaan dimulai.` : undefined;
        case "in_progress": return ticket.assignee ? `Sedang dikerjakan oleh ${ticket.assignee.name}.` : undefined;
        case "waiting_requester":
            if (itViewer) return "Menunggu jawaban pemohon.";
            if (ticket.priority === "low") return "IT membutuhkan jawaban Anda. Tiket dapat ditutup jika tidak ada tanggapan.";
            return ticket.priority_drop_at
                ? `IT membutuhkan jawaban Anda. Jika belum ada tanggapan sampai ${ParseDate(ticket.priority_drop_at)}, prioritas tiket akan turun.`
                : "IT membutuhkan jawaban Anda.";
        case "resolved":
            return itViewer ? "Menunggu penutupan." : "Periksa solusinya. Pilih Masih Bermasalah jika masalah belum selesai.";
        case "closed":
            return ticket.close_reason ? "Tiket ditutup tanpa tanggapan. Tidak ada tindakan lanjutan." : "Tiket ditutup. Tidak ada tindakan lanjutan.";
        case "cancelled": return "Tiket dibatalkan. Tidak ada tindakan lanjutan.";
        case "rejected": return "Tiket ditolak. Tidak ada tindakan lanjutan.";
    }
}

/** `code` of the 409 that refuses a type or category change after an IT Admin reclassified the ticket (BR33). */
export const TYPE_CATEGORY_LOCKED_CODE = "TYPE_CATEGORY_LOCKED";
export const TYPE_CATEGORY_LOCKED_TEXT = "Jenis dan kategori sudah ditetapkan oleh Admin IT dan tidak dapat diubah.";
/** Helper text under "Judul": the IT calendar shows the title to every employee (S11 BR19, AC39). */
export const TITLE_PUBLIC_TEXT = "Judul dapat dilihat semua karyawan di kalender IT. Jangan menulis data rahasia.";
