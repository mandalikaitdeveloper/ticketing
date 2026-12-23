import { zodResolver } from "@hookform/resolvers/zod";
import { useRef } from "react";
import { useForm } from "react-hook-form";
import type { ResponseTicketDTO, RequestTicketChangeTypeDTO } from "@ticketing/shared/ticket/ticket.schema";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Form } from "@/components/ui/form/main";
import { RadioGroupForm } from "@/components/ui/form/radio-group";
import { isAuthError } from "@/lib/list-page";
import { ChangeTypeFieldsSchema } from "../../assignment-form.schema";
import { ticketNumber } from "../../ticket.labels";
import { useFormTicketChangeType, useTicketCategories } from "../../use.ticket";
import { TicketCategoryField, ticketTypeOptions } from "../ticket-fields";
import { assignmentFormError, type AssignmentDialogProps } from "./dialog-feedback";

type Fields = Omit<RequestTicketChangeTypeDTO, "version">;

export function ChangeTypeDialog({ ticket, onClose, onCloseAutoFocus, onMissing }: AssignmentDialogProps & {
    ticket: ResponseTicketDTO;
}) {
    const change = useFormTicketChangeType(ticket.number);
    const categories = useTicketCategories();
    const form = useForm<Fields>({
        resolver: zodResolver(ChangeTypeFieldsSchema),
        defaultValues: { type: ticket.type, category_id: ticket.category.id },
    });
    const submitting = useRef(false);
    const busy = form.formState.isSubmitting || change.isPending;
    if (isAuthError(categories.error)) throw categories.error;

    async function submit(values: Fields) {
        if (submitting.current || !categories.isSuccess) return;
        submitting.current = true;
        form.clearErrors("root");
        try {
            await change.mutateAsync({ ...values, version: ticket.version });
            onClose();
        } catch (error) {
            assignmentFormError(error, form.setError, onClose, onMissing);
        } finally {
            submitting.current = false;
        }
    }

    return (
        <Dialog open onOpenChange={(open) => { if (!open && !busy) onClose(); }}>
            <DialogContent fullScreenBelowSm className="sm:max-w-xl" showCloseButton={!busy} onCloseAutoFocus={onCloseAutoFocus}>
                <DialogHeader>
                    <DialogTitle>Ubah Jenis dan Kategori</DialogTitle>
                    <DialogDescription>{ticketNumber(ticket.number)} · {ticket.title}</DialogDescription>
                </DialogHeader>
                <Form methods={form} noValidate onSubmit={form.handleSubmit(submit)} className="max-sm:flex max-sm:flex-1 max-sm:flex-col grid gap-4">
                    <RadioGroupForm name="type" control={form.control} label="Jenis permintaan" options={ticketTypeOptions} disabled={busy} />
                    <TicketCategoryField control={form.control} error={form.formState.errors.category_id}
                        categories={categories} current={ticket.category} busy={busy} />
                    {form.formState.errors.root?.message && <p role="alert" className="text-sm text-destructive">{form.formState.errors.root.message}</p>}
                    <DialogFooter>
                        <Button type="button" variant="outline" disabled={busy} onClick={onClose}>Batal</Button>
                        <Button type="submit" variant="success" disabled={busy || !categories.isSuccess}>{busy ? "Menyimpan..." : "Simpan"}</Button>
                    </DialogFooter>
                </Form>
            </DialogContent>
        </Dialog>
    );
}
