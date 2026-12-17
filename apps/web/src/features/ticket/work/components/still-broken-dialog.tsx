import type { AssignmentDialogProps } from "../../components/assignment/dialog-feedback";
import { useFormTicketReopen } from "../use.work";
import { ReopenFieldsSchema } from "../work-form.schema";
import { WorkTextDialog } from "./work-text-dialog";

export function StillBrokenDialog({ ticket, ...dialog }: AssignmentDialogProps & { ticket: { number: number; version: number } }) {
    return (
        <WorkTextDialog {...dialog} ticket={ticket} title="Masih Bermasalah" label="Penjelasan" fieldsSchema={ReopenFieldsSchema}
            description="Tiket kembali ke Staf IT dengan status Diproses." hint="Jangan menulis kata sandi."
            submitLabel="Kirim" busyLabel="Mengirim..." mutation={useFormTicketReopen(ticket.number)} />
    );
}
