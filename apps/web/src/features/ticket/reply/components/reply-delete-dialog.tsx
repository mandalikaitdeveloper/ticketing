import { useRef, useState } from "react";
import { ConfirmDialog } from "@/components/ui/dialog/dialog.confirm";
import { ApiClientError } from "@/lib/api";
import { useActionDeleteAttachment, useActionDeleteReply } from "../use.reply";

export type ReplyDeleteTarget = { id: string; label: string } & (
    { kind: "reply"; fileNames: readonly string[] } | { kind: "attachment" }
);

export function ReplyDeleteDialog({ number, version, target, onClose, onCloseAutoFocus }: {
    number: number; version: number; target: ReplyDeleteTarget; onClose: () => void; onCloseAutoFocus?: (event: Event) => void;
}) {
    const removeReply = useActionDeleteReply(number, target.id);
    const removeAttachment = useActionDeleteAttachment(number, target.id);
    const remove = target.kind === "reply" ? removeReply : removeAttachment;
    const locked = useRef(false);
    const [failed, setFailed] = useState(false);
    const message = target.kind === "reply"
        ? "Balasan dan semua lampirannya dihapus dari tiket dan tidak bisa dibuka lagi. Tanda Balasan dihapus tetap terlihat."
        : "Lampiran dihapus dari tiket dan tidak bisa dibuka lagi. Tanda Lampiran dihapus tetap terlihat.";

    async function deleteItem() {
        if (locked.current) return;
        locked.current = true;
        setFailed(false);
        try {
            await remove.mutateAsync({ version });
        } catch (error) {
            if (error instanceof ApiClientError && [403, 404, 409].includes(error.status)) return;
            setFailed(true);
            throw error;
        } finally {
            locked.current = false;
        }
    }

    return (
        <ConfirmDialog open onOpenChange={(open) => { if (!open && !locked.current) onClose(); }}
            onCloseAutoFocus={onCloseAutoFocus} title={`Hapus ${target.kind === "reply" ? "balasan" : "lampiran"} ${target.label}?`}
            description={`${message} Tindakan ini tidak bisa dibatalkan.`} confirmLabel="Hapus" pendingLabel="Menghapus..."
            variant="destructive" isPending={remove.isPending} onConfirm={deleteItem}>
            {target.kind === "reply" && target.fileNames.length > 0 && (
                <ul aria-label="Lampiran yang akan dihapus" className="list-inside list-disc text-sm text-muted-foreground">
                    {target.fileNames.map((name, index) => <li className="wrap-anywhere" key={`${index}-${name}`}>{name}</li>)}
                </ul>
            )}
            {failed && <p role="alert" className="text-sm text-destructive">Penghapusan tidak berhasil. Coba lagi.</p>}
        </ConfirmDialog>
    );
}
