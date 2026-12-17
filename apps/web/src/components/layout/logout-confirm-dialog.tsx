import { ConfirmDialog } from "@/components/ui/dialog/dialog.confirm";

export function LogoutConfirmDialog({ open, onOpenChange, onConfirm }: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    onConfirm: () => void;
}) {
    return <ConfirmDialog open={open} onOpenChange={onOpenChange} onConfirm={onConfirm}
        title="Keluar dari Ticketing?" description="Isian tiket yang belum dikirim akan hilang."
        variant="destructive" confirmLabel="Keluar" />;
}
