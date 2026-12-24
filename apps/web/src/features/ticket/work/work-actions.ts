import type { TicketActionEnumDTO, TicketViewerRelationEnumDTO } from "@ticketing/shared/ticket/ticket.schema";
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

export type WorkHeaderKind = WorkAction | "request_info" | "resolve" | "reopen";

export interface WorkHeaderEntry {
    kind: WorkHeaderKind;
    label: string;
    /** At most one entry is primary (DS-B01). A close without response is never primary. */
    primary: boolean;
    disabledText?: string;
}

/**
 * The work buttons of the ticket detail header (ui.md → Ticket detail). The answer lists the actions and the person
 * holds the key of each. The order puts the primary action first.
 */
export function workHeaderEntries(row: WorkMenuRow, has: (key: PermissionKey) => boolean): WorkHeaderEntry[] {
    const listed = (action: TicketActionEnumDTO) => row.allowed_actions.includes(action);
    const entries: WorkHeaderEntry[] = [];
    if (listed("start") && has(K.ticketWork)) entries.push({ kind: "start", label: "Mulai Proses", primary: true });
    if (listed("resolve") && has(K.ticketWork)) entries.push({ kind: "resolve", label: "Tandai Selesai", primary: true });
    if (listed("request_info") && has(K.ticketWork)) entries.push({ kind: "request_info", label: "Minta Info", primary: false });
    if (listed("reopen") && has(K.ticketReopenOwn)) entries.push({ kind: "reopen", label: "Masih Bermasalah", primary: true });
    for (const { action, label, disabledText } of workMenuEntries(row, has)) {
        if (action === "start") continue;
        entries.push({ kind: action, label, primary: action === "close", ...(disabledText ? { disabledText } : {}) });
    }
    const firstPrimary = entries.findIndex((entry) => entry.primary);
    return entries.map((entry, index) => ({ ...entry, primary: index === firstPrimary }));
}

export type BackTarget = "assignment" | "worklist" | "mine";

/**
 * Where the detail returns to. The person who reads every ticket returns to the queue. A person with only the assigned key
 * returns to the worklist. A person with both Requester and IT Staff keys returns to the worklist when the answer says that
 * the person is the PIC or a helper (`viewer_relation`, AC95). A helper has no work action, so the actions cannot decide it.
 */
export function backTarget(has: (key: PermissionKey) => boolean, viewerRelation?: TicketViewerRelationEnumDTO): BackTarget {
    if (has(K.ticketReadAll)) return "assignment";
    if (!has(K.ticketReadAssigned)) return "mine";
    if (!has(K.ticketReadOwn)) return "worklist";
    return viewerRelation === "pic" || viewerRelation === "helper" ? "worklist" : "mine";
}
