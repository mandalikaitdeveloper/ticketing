import type { AssignmentDialogProps } from "../../components/assignment/dialog-feedback";
import { ticketNumber } from "../../ticket.labels";
import { useActionTicketStart } from "../use.work";
import { WorkConfirmDialog } from "./work-confirm-dialog";

export function StartConfirmDialog({ ticket, ...dialog }: AssignmentDialogProps & {
    ticket: { number: number; title: string; version: number };
}) {
    const start = useActionTicketStart(ticket.number);
    return (
        <WorkConfirmDialog {...dialog} question={`Mulai proses ${ticketNumber(ticket.number)}?`} ticketTitle={ticket.title}
            description="Status berubah menjadi Diproses. Pemohon melihat bahwa tiket sedang dikerjakan."
            confirmLabel="Mulai Proses" busyLabel="Memulai..." failedText="Tiket tidak dapat dimulai. Coba lagi."
            pending={start.isPending} run={() => start.mutateAsync({ version: ticket.version })} />
    );
}
