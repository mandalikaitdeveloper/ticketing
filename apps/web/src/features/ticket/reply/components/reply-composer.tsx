import { zodResolver } from "@hookform/resolvers/zod";
import { useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { RequestTicketReplySchema } from "@ticketing/shared/ticket/reply/reply.schema";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Form } from "@/components/ui/form/main";
import { TextareaForm } from "@/components/ui/form/text.area";
import { ApiClientError } from "@/lib/api";
import { handleApiFormError } from "@/lib/utils/error";
import { uploadError } from "../attachment-files";
import { isReplyKeyConflict, useFormTicketReply, useTicketUploadKey } from "../use.reply";
import { TicketAttachmentsField } from "./ticket-attachments-field";

const ReplyBodySchema = RequestTicketReplySchema.pick({ body: true });

export function ReplyComposer({ number, version, onSent, answering = false, primary = true }: {
    number: number; version: number; onSent: (replayed: boolean) => void;
    /** The Requester answers a question: the button reads "Kirim Tanggapan" (work ui.md → Composer). */
    answering?: boolean;
    /** False while the header holds the primary action (DS-B01). */
    primary?: boolean;
}) {
    const reply = useFormTicketReply(number);
    const { keyFor, forgetKey } = useTicketUploadKey();
    const locked = useRef(false);
    const [files, setFiles] = useState<File[]>([]);
    const [fileIssue, setFileIssue] = useState<string>();
    const form = useForm<{ body: string }>({ resolver: zodResolver(ReplyBodySchema), defaultValues: { body: "" } });
    const busy = form.formState.isSubmitting || reply.isPending;

    async function submit({ body }: { body: string }) {
        if (locked.current) return;
        locked.current = true;
        form.clearErrors("root");
        setFileIssue(undefined);
        try {
            const result = await reply.mutateAsync({ body: { body, version, idempotency_key: keyFor(body, files) }, files });
            forgetKey();
            form.reset();
            setFiles([]);
            onSent(result.replayed);
        } catch (error) {
            if (error instanceof ApiClientError) {
                if (isReplyKeyConflict(error)) {
                    forgetKey();
                    form.setError("root", { message: "Balasan dari isian ini sudah dikirim dengan isi lain. Periksa daftar balasan sebelum mengirim lagi." });
                    return;
                }
                if ([403, 404, 409].includes(error.status)) return;
            }
            const upload = uploadError(error, files);
            if (upload?.field) setFileIssue(upload.message);
            else if (upload) form.setError("root", { message: upload.message });
            else if (!handleApiFormError(error, form.setError)) {
                form.setError("root", { message: "Balasan tidak dapat dikirim. Coba lagi." });
            }
        } finally {
            locked.current = false;
        }
    }

    return (
        <Form methods={form} noValidate className="grid gap-4 border-t pt-4" onSubmit={form.handleSubmit(submit)}>
            {form.formState.errors.root?.message && <Alert variant="destructive"><AlertDescription>{form.formState.errors.root.message}</AlertDescription></Alert>}
            <div className="space-y-1">
                <TextareaForm name="body" control={form.control} label="Balasan" maxLength={2000} required readOnly={busy}
                    error={form.formState.errors.body} aria-describedby="reply-password-hint" />
                <p id="reply-password-hint" className="text-xs text-muted-foreground">Jangan menulis kata sandi.</p>
            </div>
            <TicketAttachmentsField files={files} error={fileIssue} disabled={busy} onChange={setFiles} onError={setFileIssue} />
            <div className="flex justify-end">
                <Button type="submit" variant={primary ? "default" : "outline"} disabled={busy}>
                    {busy ? "Mengirim..." : answering ? "Kirim Tanggapan" : "Balas"}
                </Button>
            </div>
        </Form>
    );
}
