import { useRef } from "react";
import { ConfirmDialog } from "@/components/ui/dialog/dialog.confirm";
import { ApiClientError } from "@/lib/api";

interface DeleteDialogProps {
    title: string;
    description: string;
    onDelete: () => Promise<unknown>;
    onClose: () => void;
    onCloseAutoFocus: (event: Event) => void;
}

/** A refusal that a retry cannot change closes the dialog; the hook already shows its text. Any other failure keeps it open. */
export function DeleteDialog({ title, description, onDelete, onClose, onCloseAutoFocus }: DeleteDialogProps) {
    // `ConfirmDialog` disables its buttons while pending, but Escape and the close button still ask to close.
    const pending = useRef(false);

    async function remove() {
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
            title={title} description={description} confirmLabel="Hapus" variant="destructive" onConfirm={remove} />
    );
}
