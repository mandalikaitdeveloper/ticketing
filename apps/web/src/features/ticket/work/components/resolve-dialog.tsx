import { TriangleAlert } from "lucide-react";
import { useState } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { usePermissions } from "@/features/auth/use.permissions";
import { PERMISSIONS } from "@/shared/permissions";
import { useBoard } from "@/features/ticket/board/use.board";
import type { AssignmentDialogProps } from "@/features/ticket/components/assignment/dialog-feedback";
import { useFormTicketResolve } from "../use.work";
import { ResolveFieldsSchema } from "../work-form.schema";
import { WorkTextDialog } from "./work-text-dialog";

/** The count of cards outside the done column (BR19). It only informs: a failed or forbidden board read shows nothing. */
function useOpenCardCount(number: number) {
    const { has } = usePermissions();
    const canRead = has(PERMISSIONS.ticketing.ticketReadAll) || has(PERMISSIONS.ticketing.ticketReadAssigned);
    const [openedAt] = useState(() => Date.now());
    const board = useBoard(number, canRead);
    // Only a GET answer of this opening counts, never a cached one or a write answer.
    const read = canRead && !board.isError && board.data && !board.data.readFailed && board.data.readAt >= openedAt
        ? board.data : undefined;
    const progress = read?.board?.progress;
    return progress ? progress.total - progress.done : 0;
}

type ResolveDialogProps = AssignmentDialogProps & { ticket: { number: number; version: number } };

export function ResolveDialog({ ticket, ...dialog }: ResolveDialogProps) {
    const openCards = useOpenCardCount(ticket.number);
    return (
        <WorkTextDialog {...dialog} ticket={ticket} title="Tandai Selesai" label="Solusi" fieldsSchema={ResolveFieldsSchema}
            description="Pemohon membaca solusi ini dan dapat memilih Masih Bermasalah."
            submitLabel="Tandai Selesai" busyLabel="Menyimpan..." mutation={useFormTicketResolve(ticket.number)}
            notice={openCards > 0 && (
                <Alert role="status" className="border-warning/25 bg-warning/10 text-warning">
                    <TriangleAlert aria-hidden="true" />
                    <AlertDescription className="text-foreground">
                        {openCards} kartu di papan belum selesai. Tiket tetap bisa ditandai selesai.
                    </AlertDescription>
                </Alert>
            )} />
    );
}
