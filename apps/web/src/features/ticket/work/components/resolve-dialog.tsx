import type { AssignmentDialogProps } from "../../components/assignment/dialog-feedback";
import { useFormTicketResolve } from "../use.work";
import { ResolveFieldsSchema } from "../work-form.schema";
import { WorkTextDialog } from "./work-text-dialog";

export function ResolveDialog({ ticket, ...dialog }: AssignmentDialogProps & { ticket: { number: number; version: number } }) {
    return (
        <WorkTextDialog {...dialog} ticket={ticket} title="Tandai Selesai" label="Solusi" fieldsSchema={ResolveFieldsSchema}
            description="Pemohon membaca solusi ini dan dapat memilih Masih Bermasalah."
            submitLabel="Tandai Selesai" busyLabel="Menyimpan..." mutation={useFormTicketResolve(ticket.number)} />
    );
}
