import { Link, useBlocker, useNavigate } from "@tanstack/react-router";
import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useRef, useState } from "react";
import { useSetAtom } from "jotai";
import { useForm, useWatch } from "react-hook-form";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Form } from "@/components/ui/form/main";
import { usePageTitle } from "@/components/providers/page-title";
import { ApiClientError } from "@/lib/api";
import { isAuthError } from "@/lib/list-page";
import { hasUnsavedFormTextAtom } from "@/lib/unsaved-form";
import { handleApiFormError } from "@/lib/utils/error";
import { TicketFieldsSchema, type TicketFieldsValues } from "../ticket-form.schema";
import { useFormTicketCreate, useTicketCategories } from "../use.ticket";
import { TicketAttachmentsField } from "../reply/components/ticket-attachments-field";
import { attachmentError, uploadError } from "../reply/attachment-files";
import { useTicketUploadKey } from "../reply/use.reply";
import { DiscardDialog } from "./discard-dialog";
import { TicketFields } from "./ticket-fields";

export function TicketCreatePage() {
    usePageTitle("Buat Tiket");
    const navigate = useNavigate();
    const categories = useTicketCategories();
    const create = useFormTicketCreate();
    const { keyFor, forgetKey } = useTicketUploadKey();
    const [conflict, setConflict] = useState(false);
    const [files, setFiles] = useState<File[]>([]);
    const [fileError, setFileError] = useState<string>();
    const submitting = useRef(false);
    const setUnsavedText = useSetAtom(hasUnsavedFormTextAtom);
    const form = useForm<TicketFieldsValues>({
        resolver: zodResolver(TicketFieldsSchema),
        defaultValues: { title: "", category_id: "", description: "" },
    });
    const [title, description] = useWatch({ control: form.control, name: ["title", "description"] });
    const hasText = Boolean(title?.trim() || description?.trim());
    const busy = create.isPending || form.formState.isSubmitting;

    useEffect(() => { setUnsavedText(hasText); }, [hasText, setUnsavedText]);
    useEffect(() => () => setUnsavedText(false), [setUnsavedText]);

    const blocker = useBlocker({
        shouldBlockFn: ({ current, next }) => current.pathname !== next.pathname && (hasText || submitting.current),
        enableBeforeUnload: false,
        withResolver: true,
    });

    if (isAuthError(categories.error)) throw categories.error;

    async function submit(values: TicketFieldsValues) {
        if (submitting.current || !categories.data?.items.length) return;
        const problem = attachmentError(files);
        if (problem) { setFileError(problem); return; }
        submitting.current = true;
        setConflict(false);
        setFileError(undefined);
        form.clearErrors("root");
        try {
            const idempotency_key = keyFor(JSON.stringify(values), files);
            const ticket = await create.mutateAsync({ body: { ...values, idempotency_key }, files });
            forgetKey();
            setUnsavedText(false);
            await navigate({ to: "/ticket/$number", params: { number: String(ticket.number) }, ignoreBlocker: true });
        } catch (error) {
            if (error instanceof ApiClientError) {
                if (error.status === 403) return;
                if (error.status === 409) {
                    forgetKey();
                    setConflict(true);
                    return;
                }
            }
            const upload = uploadError(error, files);
            if (upload?.field) { setFileError(upload.message); return; }
            if (upload) { form.setError("root", { message: upload.message }); return; }
            if (!handleApiFormError(error, form.setError)) {
                form.setError("root", { message: "Tiket tidak dapat dibuat. Coba lagi." });
            }
        } finally {
            submitting.current = false;
        }
    }

    return (
        <div className="flex max-h-full max-w-3xl flex-col gap-4">
            <header className="shrink-0 space-y-2">
                <Link to="/ticket" className="text-sm font-medium text-primary hover:underline">Tiket Saya</Link>
                <h1 className="text-2xl font-bold tracking-tight [@media(max-height:500px)]:sr-only">Buat Tiket</h1>
            </header>
            <Form methods={form} noValidate onSubmit={form.handleSubmit(submit)} className="flex min-h-0 flex-col rounded-md border bg-card">
                {/* DS-F06: only the fields scroll, so the actions never cover attachments.
                    `relative` makes this box clip its absolute sr-only children; otherwise they scroll the whole page. */}
                <div className="relative grid grid-cols-1 gap-5 overflow-y-auto scroll-py-4 p-4 sm:p-6
                    [&_label.block]:text-sm [&_label.block]:font-semibold [&_label.block]:normal-case [&_label.block]:text-foreground">
                    <TicketFields form={form} categories={categories} busy={busy} />
                    <TicketAttachmentsField compact files={files} error={fileError} disabled={busy} onChange={setFiles} onError={setFileError} />
                </div>
                <footer className="shrink-0 space-y-3 border-t px-4 py-3 sm:px-6">
                    {conflict && <Alert variant="destructive"><AlertDescription>
                        Tiket dari isian ini sudah dibuat. Periksa Tiket Saya sebelum membuat lagi.
                    </AlertDescription></Alert>}
                    {form.formState.errors.root?.message && <p role="alert" className="text-sm text-destructive">{form.formState.errors.root.message}</p>}
                    <div className="flex flex-wrap justify-end gap-2 max-lg:[&>button]:min-h-11">
                        <Button type="button" variant="outline" disabled={busy} onClick={() => void navigate({ to: "/ticket" })}>Batal</Button>
                        <Button type="submit" variant="success" disabled={busy || categories.isPending || categories.isError || !categories.data?.items.length}>
                            {busy ? "Menyimpan..." : "Buat Tiket"}
                        </Button>
                    </div>
                </footer>
            </Form>
            {blocker.status === "blocked" && <DiscardDialog busy={busy} onKeep={blocker.reset} onDiscard={blocker.proceed} />}
        </div>
    );
}
