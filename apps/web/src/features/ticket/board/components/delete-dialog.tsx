import { useRef } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { ConfirmDialog } from "@/components/ui/dialog/dialog.confirm";
import { ApiClientError } from "@/lib/api";
import { BOARD_READ_ONLY_TEXT } from "../board.errors";

interface DeleteDialogProps {
    title: string;
    description: string;
    /** The board turned read only while the dialog was open. */
    readOnly: boolean;
    onDelete: () => Promise<unknown>;
    onClose: () => void;
    onCloseAutoFocus: (event: Event) => void;
}

/** A refusal that a retry cannot change closes the dialog; the hook already shows its text. Any other failure keeps it open. */
export function DeleteDialog({ title, description, readOnly, onDelete, onClose, onCloseAutoFocus }: DeleteDialogProps) {
    // `ConfirmDialog` disables its buttons while pending, but Escape and the close button still ask to close.
    const pending = useRef(false);

    async function remove() {
        // A throw keeps the dialog open, with the reason in it.
        if (readOnly) throw new Error(BOARD_READ_ONLY_TEXT);
        pending.current = true;
        try {
            await onDelete();
        } catch (error) {
            if (!(error instanceof ApiClientError && (error.status === 404 || error.status === 409))) throw error;
        } finally {
            pending.current = false;
        }
    }

    return (
        <ConfirmDialog open onOpenChange={(open) => { if (!open && !pending.current) onClose(); }} onCloseAutoFocus={onCloseAutoFocus}
            title={title} description={description} confirmLabel="Hapus" variant="destructive" onConfirm={remove}>
            {readOnly && <Alert variant="destructive"><AlertDescription>{BOARD_READ_ONLY_TEXT}</AlertDescription></Alert>}
        </ConfirmDialog>
    );
}
