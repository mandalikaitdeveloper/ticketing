import { ConfirmDialog } from "@/components/ui/dialog/dialog.confirm";

export function DiscardDialog({ onDiscard, onKeep, busy }: {
    onDiscard: () => void;
    onKeep: () => void;
    busy: boolean;
}) {
    return <ConfirmDialog open onOpenChange={(open) => { if (!open) onKeep(); }} onConfirm={onDiscard}
        title="Buang isian tiket?" description="Isian yang belum dikirim akan hilang."
        confirmLabel="Buang" variant="destructive" isPending={busy} />;
}
