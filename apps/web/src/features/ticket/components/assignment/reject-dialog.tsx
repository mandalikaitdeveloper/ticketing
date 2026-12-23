import { useDiscardGuard } from "@/components/ui/dialog/use-discard-guard";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRef } from "react";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Form } from "@/components/ui/form/main";
import { TextareaForm } from "@/components/ui/form/text.area";
import { RejectFieldsSchema } from "../../assignment-form.schema";
import { ticketNumber } from "../../ticket.labels";
import { useFormTicketReject } from "../../use.ticket";
import { assignmentFormError, type AssignmentDialogProps } from "./dialog-feedback";

export function RejectDialog({ ticket, onClose, onCloseAutoFocus, onMissing }: AssignmentDialogProps & {
    ticket: { number: number; title: string; version: number };
}) {
    const reject = useFormTicketReject(ticket.number);
    const form = useForm<{ reason: string }>({ resolver: zodResolver(RejectFieldsSchema), defaultValues: { reason: "" } });
    const submitting = useRef(false);
    const busy = form.formState.isSubmitting || reject.isPending;
    const discard = useDiscardGuard({ dirty: form.formState.isDirty, busy, onClose });

    async function submit({ reason }: { reason: string }) {
        if (submitting.current) return;
        submitting.current = true;
        form.clearErrors("root");
        try {
            await reject.mutateAsync({ reason, version: ticket.version });
            onClose();
        } catch (error) {
            assignmentFormError(error, form.setError, onClose, onMissing);
        } finally {
            submitting.current = false;
        }
    }

    return (
        <Dialog open onOpenChange={discard.onOpenChange}>
            <DialogContent fullScreenBelowSm onInteractOutside={discard.onInteractOutside} className="sm:max-w-md" showCloseButton={!busy} onCloseAutoFocus={onCloseAutoFocus}>
                <DialogHeader>
                    <DialogTitle>Tolak Tiket {ticketNumber(ticket.number)}?</DialogTitle>
                    <DialogDescription>{ticket.title}</DialogDescription>
                </DialogHeader>
                <Form methods={form} noValidate className="max-sm:flex max-sm:flex-1 max-sm:flex-col grid gap-4" onSubmit={form.handleSubmit(submit)}>
                    <div className="space-y-1">
                        <TextareaForm control={form.control} name="reason" label="Alasan" required maxLength={1000}
                            readOnly={busy} error={form.formState.errors.reason} aria-describedby="ticket-reject-hint" />
                        <p id="ticket-reject-hint" className="text-xs text-muted-foreground">Pemohon membaca alasan ini.</p>
                    </div>
                    {form.formState.errors.root?.message && <p role="alert" className="text-sm text-destructive">{form.formState.errors.root.message}</p>}
                    <DialogFooter>
                        <Button type="button" variant="outline" disabled={busy} onClick={discard.onCancel}>Batal</Button>
                        <Button type="submit" variant="destructive" disabled={busy}>{busy ? "Menolak..." : "Tolak Tiket"}</Button>
                    </DialogFooter>
                </Form>
            </DialogContent>
            {discard.confirm}
        </Dialog>
    );
}
