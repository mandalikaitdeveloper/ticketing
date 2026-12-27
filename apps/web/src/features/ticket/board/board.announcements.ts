import type { ResponseTicketBoardColumnDTO } from "@ticketing/shared/ticket/board/board.schema";
import { columnOfCard, type CardPlace } from "./board.move";

type Moment = "lift" | "over" | "drop" | "cancel";

export const DRAG_INSTRUCTIONS = "Tekan spasi untuk mengangkat. Gunakan tombol panah untuk memindahkan. "
    + "Tekan spasi lagi untuk meletakkan, atau Escape untuk membatalkan.";

/** The screen reader text of a card drag: the column and the position (ui.md → Layout). A drop without a place is a cancel. */
export function cardAnnouncement(kind: Moment, columns: ResponseTicketBoardColumnDTO[], cardId: string, place?: CardPlace): string {
    const source = columnOfCard(columns, cardId);
    const title = source?.cards.find((card) => card.id === cardId)?.title;
    if (!source || !title) return "";
    if (kind === "lift") {
        return `Kartu ${title} diangkat dari ${source.name}, posisi ${source.cards.findIndex((card) => card.id === cardId) + 1} dari ${source.cards.length}.`;
    }
    const target = columns.find((column) => column.id === place?.columnId);
    if (kind === "over" && (!place || !target)) return `Kartu ${title} di luar papan.`;
    if (kind === "cancel" || !place || !target) return `Pemindahan kartu ${title} dibatalkan.`;
    const count = target.cards.length + (target.id === source.id ? 0 : 1);
    return `Kartu ${title} ${kind === "over" ? "berada di" : "dipindah ke"} ${target.name}, posisi ${place.position + 1} dari ${count}.`;
}

export function columnAnnouncement(kind: Moment, columns: ResponseTicketBoardColumnDTO[], columnId: string, position?: number): string {
    const index = columns.findIndex((column) => column.id === columnId);
    const column = columns[index];
    if (!column) return "";
    if (kind === "lift") return `Kolom ${column.name} diangkat dari posisi ${index + 1} dari ${columns.length}.`;
    const outside = position === undefined || position < 0;
    if (kind === "over" && outside) return `Kolom ${column.name} di luar papan.`;
    if (kind === "cancel" || outside) return `Pemindahan kolom ${column.name} dibatalkan.`;
    return `Kolom ${column.name} ${kind === "over" ? "berada di" : "dipindah ke"} posisi ${position + 1} dari ${columns.length}.`;
}
