import { useDiscardGuard } from "@/components/ui/dialog/use-discard-guard";
import { zodResolver } from "@hookform/resolvers/zod";
import type { UseMutationResult } from "@tanstack/react-query";
import { useRef, useState, type ReactNode } from "react";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import type { RequestTicketReplyDTO } from "@ticketing/shared/ticket/reply/reply.schema";
import type { ResponseTicketWorkResultDTO } from "@ticketing/shared/ticket/work/work.schema";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Form } from "@/components/ui/form/main";
import { TextareaForm } from "@/components/ui/form/text.area";
import { ApiClientError } from "@/lib/api";
import { assignmentFormError, type AssignmentDialogProps } from "../../components/assignment/dialog-feedback";
import { uploadError } from "../../reply/attachment-files";
import { isReplyKeyConflict, useTicketUploadKey } from "../../reply/use.reply";
import { TicketAttachmentsField } from "../../reply/components/ticket-attachments-field";
import { ticketNumber } from "../../ticket.labels";

export type WorkTextMutation = UseMutationResult<
    ResponseTicketWorkResultDTO, ApiClientError, { body: RequestTicketReplyDTO; files: readonly File[] }
>;

/**
 * The dialog of the three text actions (request info, resolve, still broken): one text, up to 3 files, one key per open.
 * The key comes from the typed text and the files only, so a retry sends the same key and a changed text a new one (FS10, L035).
 */
export function WorkTextDialog({ ticket, title, label, fieldsSchema, description, hint, submitLabel, busyLabel, notice, mutation, onClose, onCloseAutoFocus, onMissing }:
    AssignmentDialogProps & {
        ticket: { number: number; version: number };
        title: string;
        label: string;
        /** The schema of this action: its messages name its own field, not the reply label. */
        fieldsSchema: z.ZodType<{ body: string }, { body: string }>;
        description: string;
        hint?: string;
        submitLabel: string;
        busyLabel: string;
        /** Shown above the text field, for example the open card warning of the resolve dialog. */
        notice?: ReactNode;
        mutation: WorkTextMutation;
    }) {
    const { keyFor, forgetKey } = useTicketUploadKey();
    const submitting = useRef(false);
    const [files, setFiles] = useState<File[]>([]);
    const [fileIssue, setFileIssue] = useState<string>();
    const form = useForm<{ body: string }>({ resolver: zodResolver(fieldsSchema), defaultValues: { body: "" } });
    const busy = form.formState.isSubmitting || mutation.isPending;
    const discard = useDiscardGuard({ dirty: form.formState.isDirty || files.length > 0, busy, onClose });

    async function submit({ body }: { body: string }) {
        if (submitting.current) return;
        submitting.current = true;
        form.clearErrors("root");
        setFileIssue(undefined);
        try {
            await mutation.mutateAsync({ body: { body, version: ticket.version, idempotency_key: keyFor(body, files) }, files });
            forgetKey();
            onClose();
        } catch (error) {
            if (error instanceof ApiClientError && isReplyKeyConflict(error)) {
                forgetKey();
                form.setError("root", { message: "Isian ini sudah dikirim dengan isi lain. Periksa tiket sebelum mengirim lagi." });
                return;
            }
            const upload = uploadError(error, files);
            if (upload?.field) setFileIssue(upload.message);
            else if (upload) form.setError("root", { message: upload.message });
            else assignmentFormError(error, form.setError, onClose, onMissing);
        } finally {
            submitting.current = false;
        }
    }

    return (
        <Dialog open onOpenChange={discard.onOpenChange}>
            <DialogContent fullScreenBelowSm onInteractOutside={discard.onInteractOutside} className="sm:max-w-lg" showCloseButton={!busy} onCloseAutoFocus={onCloseAutoFocus}>
                <DialogHeader>
                    <DialogTitle>{title} {ticketNumber(ticket.number)}</DialogTitle>
                    <DialogDescription>{description}</DialogDescription>
                </DialogHeader>
                <Form methods={form} noValidate className="max-sm:flex max-sm:flex-1 max-sm:flex-col grid gap-4" onSubmit={form.handleSubmit(submit)}>
                    {form.formState.errors.root?.message && <Alert variant="destructive"><AlertDescription>{form.formState.errors.root.message}</AlertDescription></Alert>}
                    {notice}
                    <div className="space-y-1">
                        {/* The DOM id differs from the reply composer's `body` on the same page, so each label finds its own field. */}
                        <TextareaForm control={form.control} name="body" id="work-text-body" label={label} required maxLength={2000}
                            readOnly={busy} error={form.formState.errors.body} aria-describedby={hint ? "work-text-hint" : undefined} />
                        {hint && <p id="work-text-hint" className="text-xs text-muted-foreground">{hint}</p>}
                    </div>
                    <TicketAttachmentsField files={files} error={fileIssue} disabled={busy} onChange={setFiles} onError={setFileIssue} />
                    <DialogFooter>
                        <Button type="button" variant="outline" disabled={busy} onClick={discard.onCancel}>Batal</Button>
                        <Button type="submit" disabled={busy}>{busy ? busyLabel : submitLabel}</Button>
                    </DialogFooter>
                </Form>
            </DialogContent>
            {discard.confirm}
        </Dialog>
    );
}
