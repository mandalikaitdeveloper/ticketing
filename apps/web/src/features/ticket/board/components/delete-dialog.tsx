import { ConfirmDialog } from "@/components/ui/dialog/dialog.confirm";
import { ApiClientError } from "@/lib/api";

/** A refusal that a retry cannot change closes the dialog; the hook already shows its text. Any other failure keeps it open. */
export function DeleteDialog({ title, description, onDelete, onClose, onCloseAutoFocus }: {
    title: string;
    description: string;
    onDelete: () => Promise<unknown>;
    onClose: () => void;
    onCloseAutoFocus: (event: Event) => void;
}) {
    async function confirm() {
        try {
            await onDelete();
        } catch (error) {
            if (!(error instanceof ApiClientError && (error.status === 404 || error.status === 409))) throw error;
        }
    }

    return (
        <ConfirmDialog open onOpenChange={(open) => { if (!open) onClose(); }} onCloseAutoFocus={onCloseAutoFocus}
            title={title} description={description} confirmLabel="Hapus" variant="destructive" onConfirm={confirm} />
    );
}
