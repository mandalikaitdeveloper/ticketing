import type { AssignmentDialogProps } from "../../components/assignment/dialog-feedback";
import type { WorkAction } from "../work-actions";
import { CloseConfirmDialog } from "./close-confirm-dialog";
import { CloseNoResponseDialog } from "./close-no-response-dialog";
import { StartConfirmDialog } from "./start-confirm-dialog";

export interface WorkActionTicket {
    number: number;
    title: string;
    version: number;
    close_allowed_at: Date | string | null;
    no_response_close_at: Date | string | null;
}

/** Opens the dialog of a work action from a list row or the detail. The three screens share it. */
export function WorkActionDialog({ action, ticket, ...dialog }: AssignmentDialogProps & { action: WorkAction; ticket: WorkActionTicket }) {
    if (action === "start") return <StartConfirmDialog ticket={ticket} {...dialog} />;
    if (action === "close") return <CloseConfirmDialog ticket={ticket} {...dialog} />;
    return <CloseNoResponseDialog ticket={ticket} {...dialog} />;
}
