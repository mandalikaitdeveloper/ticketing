import type { AssignmentDialogProps } from "../../components/assignment/dialog-feedback";
import { useFormTicketRequestInfo } from "../use.work";
import { WorkTextDialog } from "./work-text-dialog";

export function RequestInfoDialog({ ticket, ...dialog }: AssignmentDialogProps & { ticket: { number: number; version: number } }) {
    return (
        <WorkTextDialog {...dialog} ticket={ticket} title="Minta Info" label="Pertanyaan"
            description="Pemohon membaca pertanyaan ini. Target berhenti sampai pemohon menjawab."
            submitLabel="Kirim Pertanyaan" busyLabel="Mengirim..." mutation={useFormTicketRequestInfo(ticket.number)} />
    );
}
