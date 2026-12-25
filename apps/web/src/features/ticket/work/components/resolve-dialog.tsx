import { TriangleAlert } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { usePermissions } from "@/features/auth/use.permissions";
import { PERMISSIONS } from "@/shared/permissions";
import { useBoard } from "../../board/use.board";
import type { AssignmentDialogProps } from "../../components/assignment/dialog-feedback";
import { useFormTicketResolve } from "../use.work";
import { ResolveFieldsSchema } from "../work-form.schema";
import { WorkTextDialog } from "./work-text-dialog";

/** The count of cards outside the done column (BR19). It only informs: a failed or forbidden board read shows nothing. */
function useOpenCardCount(number: number) {
    const { has } = usePermissions();
    const board = useBoard(number, has(PERMISSIONS.ticketing.ticketReadAll) || has(PERMISSIONS.ticketing.ticketReadAssigned));
    // Only an answer of this opening counts, never a cached one.
    const progress = board.isFetchedAfterMount && !board.isError ? board.data?.board?.progress : undefined;
    return progress ? progress.total - progress.done : 0;
}

export function ResolveDialog({ ticket, ...dialog }: AssignmentDialogProps & { ticket: { number: number; version: number } }) {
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
