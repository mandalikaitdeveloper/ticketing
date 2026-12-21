import type { NotificationAudienceDTO, NotificationTypeDTO } from "@ticketing/shared/enums";
import type { ResponseNotificationDTO } from "@ticketing/shared/ticket/notification/notification.schema";

// Event text per ui.md → Event text. Plain text only: React escapes it, never render it as HTML (BR19).
// The text has no actor name, so a rename never makes an old item wrong.

type TextBuilder = (n: number, item: ResponseNotificationDTO) => string | null;

const PRIORITY_LABEL: Readonly<Record<string, string>> = { high: "Tinggi", medium: "Sedang", low: "Rendah" };

const plain = (build: (n: number) => string): TextBuilder => (n) => build(n);

const EVENT_TEXT: Readonly<Partial<Record<NotificationTypeDTO, Partial<Record<NotificationAudienceDTO, TextBuilder>>>>> = {
    ticket_created: { it_admin: plain((n) => `Tiket baru TKT-${n} masuk`) },
    ticket_cancelled: { it_admin: plain((n) => `TKT-${n} dibatalkan pemohon`) },
    ticket_rejected: {
        requester: plain((n) => `TKT-${n} ditolak tim IT`),
        assignee: plain((n) => `TKT-${n} yang ditugaskan kepada Anda ditolak`),
    },
    ticket_assigned: {
        requester: (n, item) => (item.staff ? `TKT-${n} ditugaskan ke ${item.staff.name}` : null),
        assignee: plain((n) => `TKT-${n} ditugaskan kepada Anda`),
    },
    ticket_reassigned: {
        requester: (n, item) => (item.staff ? `TKT-${n} dialihkan ke ${item.staff.name}` : null),
        assignee: plain((n) => `TKT-${n} dialihkan kepada Anda`),
        previous_assignee: plain((n) => `TKT-${n} dialihkan ke staf lain`),
    },
    work_started: { requester: plain((n) => `Pengerjaan TKT-${n} dimulai`) },
    info_requested: { requester: plain((n) => `Tim IT meminta informasi untuk TKT-${n}`) },
    requester_replied: {
        assignee: plain((n) => `Pemohon membalas TKT-${n}`),
        it_admin: plain((n) => `Pemohon membalas TKT-${n}`),
    },
    it_replied: {
        requester: plain((n) => `Tim IT membalas TKT-${n}`),
        assignee: plain((n) => `Admin IT membalas TKT-${n}`),
    },
    target_missed: {
        assignee: plain((n) => `Target TKT-${n} terlewati`),
        it_admin: plain((n) => `Target TKT-${n} terlewati`),
    },
    ticket_resolved: { requester: plain((n) => `TKT-${n} selesai. Periksa hasilnya`) },
    ticket_reopened: {
        assignee: plain((n) => `TKT-${n} dibuka kembali: masih bermasalah`),
        it_admin: plain((n) => `TKT-${n} dibuka kembali: masih bermasalah`),
    },
    ticket_closed: {
        requester: plain((n) => `TKT-${n} ditutup`),
        assignee: plain((n) => `TKT-${n} ditutup`),
    },
    priority_reminder: { requester: plain((n) => `Jawab TKT-${n} agar prioritasnya tidak turun`) },
    priority_dropped: (() => {
        const build: TextBuilder = (n, item) => {
            const label = item.priority ? PRIORITY_LABEL[item.priority] : undefined;
            return label ? `Prioritas TKT-${n} turun menjadi ${label}` : null;
        };
        return { requester: build, assignee: build, it_admin: build };
    })(),
    ticket_closed_no_response: {
        requester: plain((n) => `TKT-${n} ditutup tanpa tanggapan`),
        assignee: plain((n) => `TKT-${n} ditutup tanpa tanggapan`),
    },
    ticket_helper_added: { helper: plain((n) => `Anda ditambahkan sebagai pendamping TKT-${n}`) },
    ticket_helper_removed: { helper: plain((n) => `Anda dilepas dari TKT-${n}`) },
};

/** Line 1 of a panel item. An unknown or incomplete pair gives the fallback, so a new type never breaks an older build. */
export function notificationText(item: ResponseNotificationDTO): string {
    const n = item.ticket.number;
    const build = EVENT_TEXT[item.type]?.[item.audience];
    return build?.(n, item) ?? `Ada pembaruan pada TKT-${n}`;
}

// Antrean Saya is the S6 worklist screen (docs/modules/ticket/work/ui.md → Screens).
const WORKLIST_PATH = "/ticket/worklist";

/** Link per recipient (ui.md → Link per recipient). A plain path: the ticket detail route comes from another branch. */
export function notificationHref(item: ResponseNotificationDTO): string {
    // A removed helper can no longer read the ticket, so the link goes to Antrean Saya (AC101).
    return item.audience === "previous_assignee" || item.type === "ticket_helper_removed" ? WORKLIST_PATH : `/ticket/${item.ticket.number}`;
}

const TIME_FORMAT = new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
});

/** "16 Des 2026, 10.00" in Asia/Jakarta (ui.md → Item line 3). */
export function formatNotificationTime(value: Date | string): string {
    // apiFetch returns JSON text: a date arrives as an ISO string although the DTO type says Date.
    const parts = Object.fromEntries(TIME_FORMAT.formatToParts(new Date(value)).map((p) => [p.type, p.value]));
    return `${parts.day} ${parts.month} ${parts.year}, ${parts.hour}.${parts.minute}`;
}
