import { useRef, useState } from "react";
import type { ResponseTicketDTO } from "@ticketing/shared/ticket/ticket.schema";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ApiClientError } from "@/lib/api";
import { ticketNumber } from "../ticket.labels";
import { useActionTicketCancel } from "../use.ticket";

export function TicketCancelDialog({ ticket, onClose, onCloseAutoFocus }: {
    ticket: ResponseTicketDTO;
    onClose: () => void;
    onCloseAutoFocus: (event: Event) => void;
}) {
    const cancel = useActionTicketCancel(ticket.number);
    const submitting = useRef(false);
    const [failed, setFailed] = useState(false);

    async function cancelTicket() {
        if (submitting.current) return;
        submitting.current = true;
        setFailed(false);
        try {
            await cancel.mutateAsync({ version: ticket.version });
            onClose();
        } catch (error) {
            if (error instanceof ApiClientError && [403, 404, 409].includes(error.status)) onClose();
            else setFailed(true);
        } finally {
            submitting.current = false;
        }
    }

    return (
        <Dialog open onOpenChange={(open) => { if (!open && !cancel.isPending) onClose(); }}>
            <DialogContent className="sm:max-w-md" showCloseButton={!cancel.isPending} onCloseAutoFocus={onCloseAutoFocus}>
                <DialogHeader>
                    <DialogTitle>Batalkan tiket {ticketNumber(ticket.number)}?</DialogTitle>
                    <DialogDescription>Tiket yang dibatalkan tidak bisa dibuka lagi.</DialogDescription>
                </DialogHeader>
                {failed && <p role="alert" className="text-sm text-destructive">Tiket tidak dapat dibatalkan. Coba lagi.</p>}
                <DialogFooter>
                    <Button type="button" variant="outline" autoFocus onClick={onClose} disabled={cancel.isPending}>Kembali</Button>
                    <Button type="button" variant="destructive" onClick={() => void cancelTicket()} disabled={cancel.isPending}>
                        {cancel.isPending ? "Membatalkan..." : "Batalkan Tiket"}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
