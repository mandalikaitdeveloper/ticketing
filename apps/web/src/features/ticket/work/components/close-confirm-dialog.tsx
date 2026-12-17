import type { AssignmentDialogProps } from "../../components/assignment/dialog-feedback";
import { ticketNumber } from "../../ticket.labels";
import { useActionTicketClose } from "../use.work";
import { waitConflictText } from "../work.errors";
import { WorkConfirmDialog } from "./work-confirm-dialog";

export function CloseConfirmDialog({ ticket, ...dialog }: AssignmentDialogProps & {
    ticket: { number: number; title: string; version: number; close_allowed_at: Date | string | null };
}) {
    const close = useActionTicketClose(ticket.number);
    return (
        <WorkConfirmDialog {...dialog} question={`Tutup tiket ${ticketNumber(ticket.number)}?`} ticketTitle={ticket.title}
            description="Tiket yang ditutup tidak dapat dibuka lagi. Pemohon membuat tiket baru jika masalah muncul lagi."
            confirmLabel="Tutup Tiket" busyLabel="Menutup..." failedText="Tiket tidak dapat ditutup. Coba lagi."
            pending={close.isPending} run={() => close.mutateAsync({ version: ticket.version })}
            conflictText={(error) => waitConflictText(error, "close", ticket.close_allowed_at)} />
    );
}
