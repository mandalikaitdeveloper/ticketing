import { useDiscardGuard } from "@/components/ui/dialog/use-discard-guard";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRef, useState } from "react";
import { useForm } from "react-hook-form";
import type { ResponseTicketDTO } from "@ticketing/shared/ticket/ticket.schema";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Form } from "@/components/ui/form/main";
import { apiErrorCode, ApiClientError } from "@/lib/api";
import { isAuthError } from "@/lib/list-page";
import { handleApiFormError } from "@/lib/utils/error";
import { TicketFieldsSchema, type TicketFieldsValues } from "../ticket-form.schema";
import { ticketNumber, TYPE_CATEGORY_LOCKED_CODE, TYPE_CATEGORY_LOCKED_TEXT } from "../ticket.labels";
import { useFormTicketEdit, useTicket, useTicketCategories } from "../use.ticket";
import { TicketFields } from "./ticket-fields";

export function TicketEditDialog({ ticket, onClose, onCloseAutoFocus }: {
    ticket: ResponseTicketDTO;
    onClose: () => void;
    onCloseAutoFocus: (event: Event) => void;
}) {
    const edit = useFormTicketEdit(ticket.number);
    const categories = useTicketCategories();
    // The page passes a snapshot. The cached detail holds the lock state after a reload.
    const detail = useTicket(ticket.number);
    const latest = detail.data ?? ticket;
    const locked = latest.type_category_locked;
    const submitting = useRef(false);
    const [lockRefused, setLockRefused] = useState(false);
    const form = useForm<TicketFieldsValues>({
        resolver: zodResolver(TicketFieldsSchema),
        defaultValues: { title: ticket.title, description: ticket.description, type: ticket.type, category_id: ticket.category.id },
    });
    const busy = edit.isPending || form.formState.isSubmitting;
    const discard = useDiscardGuard({ dirty: form.formState.isDirty, busy, onClose });

    if (isAuthError(categories.error)) throw categories.error;

    async function submit(values: TicketFieldsValues) {
        if (submitting.current || !categories.data) return;
        submitting.current = true;
        form.clearErrors("root");
        setLockRefused(false);
        try {
            await edit.mutateAsync({ ...values, version: latest.version });
            onClose();
        } catch (error) {
            if (apiErrorCode(error) === TYPE_CATEGORY_LOCKED_CODE) {
                // Keep the typed title and description; show the stored type and category from a fresh detail.
                setLockRefused(true);
                const { data: fresh } = await detail.refetch();
                if (fresh) {
                    form.setValue("type", fresh.type);
                    form.setValue("category_id", fresh.category.id);
                }
                return;
            }
            if (error instanceof ApiClientError && error.status === 409) {
                // The hook already showed the toast and reloads the detail. A stale version keeps the typed text and the
                // next save sends the new version. A ticket that no longer allows an edit closes the dialog (F9).
                const { data: fresh } = await detail.refetch();
                if (!fresh?.allowed_actions.includes("edit")) onClose();
                return;
            }
            if (error instanceof ApiClientError && [403, 404].includes(error.status)) {
                onClose();
                return;
            }
            if (!handleApiFormError(error, form.setError)) {
                form.setError("root", { message: "Perubahan tidak dapat disimpan. Coba lagi." });
            }
        } finally {
            submitting.current = false;
        }
    }

    return (
        <Dialog open onOpenChange={discard.onOpenChange}>
            <DialogContent fullScreenBelowSm onInteractOutside={discard.onInteractOutside} className="sm:max-w-2xl" showCloseButton={!busy} onCloseAutoFocus={onCloseAutoFocus}>
                <DialogHeader>
                    <DialogTitle>Ubah Tiket</DialogTitle>
                    <DialogDescription>{ticketNumber(ticket.number)}</DialogDescription>
                </DialogHeader>
                <Form methods={form} noValidate onSubmit={form.handleSubmit(submit)} className="max-sm:flex max-sm:flex-1 max-sm:flex-col grid gap-4">
                    <TicketFields form={form} categories={categories} current={ticket.category} busy={busy} typeCategoryLocked={locked} />
                    {lockRefused && <Alert variant="destructive"><AlertDescription>{TYPE_CATEGORY_LOCKED_TEXT}</AlertDescription></Alert>}
                    {form.formState.errors.root?.message && <p role="alert" className="text-sm text-destructive">{form.formState.errors.root.message}</p>}
                    <DialogFooter>
                        <Button type="button" variant="outline" disabled={busy} onClick={discard.onCancel}>Batal</Button>
                        <Button type="submit" variant="success" disabled={busy || categories.isPending || categories.isError}>
                            {busy ? "Menyimpan..." : "Simpan"}
                        </Button>
                    </DialogFooter>
                </Form>
            </DialogContent>
            {discard.confirm}
        </Dialog>
    );
}
