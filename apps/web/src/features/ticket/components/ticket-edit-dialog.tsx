import { zodResolver } from "@hookform/resolvers/zod";
import { useRef } from "react";
import { useForm } from "react-hook-form";
import type { ResponseTicketDTO } from "@ticketing/shared/ticket/ticket.schema";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Form } from "@/components/ui/form/main";
import { ApiClientError } from "@/lib/api";
import { isAuthError } from "@/lib/list-page";
import { handleApiFormError } from "@/lib/utils/error";
import { TicketFieldsSchema, type TicketFieldsValues } from "../ticket-form.schema";
import { ticketNumber } from "../ticket.labels";
import { useFormTicketEdit, useTicketCategories } from "../use.ticket";
import { TicketFields } from "./ticket-fields";

export function TicketEditDialog({ ticket, onClose, onCloseAutoFocus }: {
    ticket: ResponseTicketDTO;
    onClose: () => void;
    onCloseAutoFocus: (event: Event) => void;
}) {
    const edit = useFormTicketEdit(ticket.number);
    const categories = useTicketCategories();
    const submitting = useRef(false);
    const form = useForm<TicketFieldsValues>({
        resolver: zodResolver(TicketFieldsSchema),
        defaultValues: { title: ticket.title, description: ticket.description, type: ticket.type, category_id: ticket.category.id },
    });
    const busy = edit.isPending || form.formState.isSubmitting;

    if (isAuthError(categories.error)) throw categories.error;

    async function submit(values: TicketFieldsValues) {
        if (submitting.current || !categories.data) return;
        submitting.current = true;
        form.clearErrors("root");
        try {
            await edit.mutateAsync({ ...values, version: ticket.version });
            onClose();
        } catch (error) {
            if (error instanceof ApiClientError && [403, 404, 409].includes(error.status)) {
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
        <Dialog open onOpenChange={(open) => { if (!open && !busy) onClose(); }}>
            <DialogContent className="sm:max-w-2xl" showCloseButton={!busy} onCloseAutoFocus={onCloseAutoFocus}>
                <DialogHeader>
                    <DialogTitle>Ubah Tiket</DialogTitle>
                    <DialogDescription>{ticketNumber(ticket.number)}</DialogDescription>
                </DialogHeader>
                <Form methods={form} noValidate onSubmit={form.handleSubmit(submit)} className="grid gap-4">
                    <TicketFields form={form} categories={categories} current={ticket.category} busy={busy} />
                    {form.formState.errors.root?.message && <p role="alert" className="text-sm text-destructive">{form.formState.errors.root.message}</p>}
                    <DialogFooter>
                        <Button type="button" variant="outline" disabled={busy} onClick={onClose}>Batal</Button>
                        <Button type="submit" disabled={busy || categories.isPending || categories.isError}>
                            {busy ? "Menyimpan..." : "Simpan"}
                        </Button>
                    </DialogFooter>
                </Form>
            </DialogContent>
        </Dialog>
    );
}
