import { useDiscardGuard } from "@/components/ui/dialog/use-discard-guard";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRef } from "react";
import { useForm } from "react-hook-form";
import { useSetAtom } from "jotai";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Form } from "@/components/ui/form/main";
import { TextareaForm } from "@/components/ui/form/text.area";
import { errorAtom } from "@/shared/store";
import { assignmentFormError, type AssignmentDialogProps } from "../../components/assignment/dialog-feedback";
import { ticketNumber } from "../../ticket.labels";
import { useActionTicketCloseNoResponse } from "../use.work";
import { CloseNoResponseFieldsSchema } from "../work-form.schema";
import { waitConflictText } from "../work.errors";

export function CloseNoResponseDialog({ ticket, onClose, onCloseAutoFocus, onMissing }: AssignmentDialogProps & {
    ticket: { number: number; title: string; version: number; no_response_close_at: Date | string | null };
}) {
    const close = useActionTicketCloseNoResponse(ticket.number);
    const showError = useSetAtom(errorAtom);
    const form = useForm<{ reason: string }>({ resolver: zodResolver(CloseNoResponseFieldsSchema), defaultValues: { reason: "" } });
    const submitting = useRef(false);
    const busy = form.formState.isSubmitting || close.isPending;
    const discard = useDiscardGuard({ dirty: form.formState.isDirty, busy, onClose });

    async function submit({ reason }: { reason: string }) {
        if (submitting.current) return;
        submitting.current = true;
        form.clearErrors("root");
        try {
            await close.mutateAsync({ reason, version: ticket.version });
            onClose();
        } catch (error) {
            const text = waitConflictText(error, "close_without_response", ticket.no_response_close_at);
            if (text) {
                showError({ message: text });
                onClose();
            } else assignmentFormError(error, form.setError, onClose, onMissing);
        } finally {
            submitting.current = false;
        }
    }

    return (
        <Dialog open onOpenChange={discard.onOpenChange}>
            <DialogContent fullScreenBelowSm onInteractOutside={discard.onInteractOutside} className="sm:max-w-md" showCloseButton={!busy} onCloseAutoFocus={onCloseAutoFocus}>
                <DialogHeader>
                    <DialogTitle>Tutup {ticketNumber(ticket.number)} tanpa tanggapan?</DialogTitle>
                    <DialogDescription className="break-words">{ticket.title}</DialogDescription>
                </DialogHeader>
                <Form methods={form} noValidate className="max-sm:flex max-sm:flex-1 max-sm:flex-col grid gap-4" onSubmit={form.handleSubmit(submit)}>
                    <div className="space-y-1">
                        <TextareaForm control={form.control} name="reason" label="Alasan" required maxLength={1000}
                            readOnly={busy} error={form.formState.errors.reason} aria-describedby="close-no-response-hint" />
                        <p id="close-no-response-hint" className="text-xs text-muted-foreground">
                            Pemohon dapat membaca alasan ini. Tiket yang ditutup tidak dapat dibuka lagi.
                        </p>
                    </div>
                    {form.formState.errors.root?.message && <p role="alert" className="text-sm text-destructive">{form.formState.errors.root.message}</p>}
                    <DialogFooter>
                        <Button type="button" variant="outline" disabled={busy} onClick={discard.onCancel}>Batal</Button>
                        <Button type="submit" disabled={busy}>{busy ? "Menutup..." : "Tutup Tiket"}</Button>
                    </DialogFooter>
                </Form>
            </DialogContent>
            {discard.confirm}
        </Dialog>
    );
}
