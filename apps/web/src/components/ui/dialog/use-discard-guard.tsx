import { useState } from "react";
import type { ComponentProps } from "react";
import type { DialogContent } from "@/components/ui/dialog";
import { ConfirmDialog } from "./dialog.confirm";

type Props = { dirty: boolean; busy: boolean; onClose: () => void };

export function useDiscardGuard({ dirty, busy, onClose }: Props) {
    const [asking, setAsking] = useState(false);

    function requestClose() {
        if (busy) return;
        if (dirty) setAsking(true);
        else onClose();
    }

    const onInteractOutside: ComponentProps<typeof DialogContent>["onInteractOutside"] = (event) => {
        if (dirty || busy) event.preventDefault();
    };

    return {
        onOpenChange: (open: boolean) => { if (!open) requestClose(); },
        onInteractOutside,
        onCancel: requestClose,
        confirm: asking && <ConfirmDialog open onOpenChange={setAsking}
            title="Buang isian?" description="Isian yang belum disimpan akan hilang."
            confirmLabel="Buang" variant="destructive" onConfirm={onClose} />,
    };
}
