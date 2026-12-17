import type { TicketActionEnumDTO } from "@ticketing/shared/ticket/ticket.schema";
import { PERMISSIONS, type PermissionKey } from "@/shared/permissions";
import { closeWaitText } from "../ticket.labels";

export type WorkAction = "start" | "close" | "close_without_response";

export interface WorkMenuEntry {
    action: WorkAction;
    label: string;
    /** Set while the server refuses the action. The entry shows disabled with this text. */
    disabledText?: string;
}

/** The fields of a worklist row, a queue row, and the detail that decide the work entries. */
export interface WorkMenuRow {
    allowed_actions: readonly TicketActionEnumDTO[];
    close_open: boolean;
    close_allowed_at: Date | string | null;
    no_response_close_open: boolean;
    no_response_close_at: Date | string | null;
}

const K = PERMISSIONS.ticketing;

/**
 * Menu entries for the work actions of a row (D1, D4). An entry shows when `allowed_actions` lists it and the person holds
 * its key. A close entry is disabled while the server flag is false; the web reads no browser clock (S10 BR24).
 */
export function workMenuEntries(row: WorkMenuRow, has: (key: PermissionKey) => boolean): WorkMenuEntry[] {
    const entries: WorkMenuEntry[] = [];
    const canClose = has(K.ticketCloseAssigned) || has(K.ticketCloseAll);
    if (row.allowed_actions.includes("start") && has(K.ticketWork)) entries.push({ action: "start", label: "Mulai Proses" });
    if (row.allowed_actions.includes("close") && canClose) {
        entries.push({ action: "close", label: "Tutup Tiket", ...disabledWhen(!row.close_open, row.close_allowed_at) });
    }
    if (row.allowed_actions.includes("close_without_response") && canClose) {
        entries.push({
            action: "close_without_response", label: "Tutup Tanpa Tanggapan",
            ...disabledWhen(!row.no_response_close_open, row.no_response_close_at),
        });
    }
    return entries;
}

function disabledWhen(refused: boolean, moment: Date | string | null): { disabledText?: string } {
    if (!refused) return {};
    return { disabledText: moment ? closeWaitText(moment) : "Belum dapat ditutup" };
}
