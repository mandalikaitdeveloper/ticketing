import type { TicketActionEnumDTO } from "@ticketing/shared/ticket/ticket.schema";
import { PERMISSIONS, type PermissionKey } from "@/shared/permissions";

// Prefer the editor when it can handle both an in-place update and a PIC transfer.
const actions = [
    { kind: "assign", label: "Tugaskan", variant: "default" },
    { kind: "change_priority", label: "Ubah Penugasan", variant: "outline" },
    { kind: "reassign", label: "Alihkan", variant: "outline" },
] as const;

export function assignmentAction(allowed: readonly TicketActionEnumDTO[], has: (key: PermissionKey) => boolean) {
    if (!has(PERMISSIONS.ticketing.ticketAssign)) return;
    return actions.find(({ kind }) => allowed.includes(kind));
}
