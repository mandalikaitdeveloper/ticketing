import { useEffect, useRef } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { PlugZap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Form } from "@/components/ui/form/main";
import { InputForm } from "@/components/ui/form/input";
import { TextareaForm } from "@/components/ui/form/text.area";
import { handleApiFormError } from "@/lib/utils/error";
import type { ResponseIntegrationClientDTO } from "@ticketing/shared/integration/client/client.schema";
import {
    IntegrationClientFormSchema, formErrorMessage, toIntegrationClientFormValues, toIntegrationClientRequest,
    type IntegrationClientFormValues,
} from "../integration-client-form.schema";
import { useFormIntegrationClient } from "../use.integration-client";

interface Props {
    client: ResponseIntegrationClientDTO | null;
    open: boolean;
    onOpenChange: (open: boolean) => void;
}

export function IntegrationClientFormDialog({ client, open, onOpenChange }: Props) {
    const isEdit = client !== null;
    const { create, update } = useFormIntegrationClient();
    const form = useForm<IntegrationClientFormValues>({ resolver: zodResolver(IntegrationClientFormSchema), defaultValues: toIntegrationClientFormValues(null) });

    // Reset hanya saat dialog baru dibuka: refetch di latar (last_used_at berubah tiap menit) tidak boleh menimpa ketikan admin.
    const wasOpen = useRef(false);
    useEffect(() => {
        if (open && !wasOpen.current) {
            form.reset(toIntegrationClientFormValues(client));
        }
        wasOpen.current = open;
    }, [open, client, form]);

    const onSubmit = async (values: IntegrationClientFormValues) => {
        const body = toIntegrationClientRequest(IntegrationClientFormSchema.parse(values));
        try {
            if (client) {
                const { code: _code, ...rest } = body;
                await update.mutateAsync({ code: client.code, body: rest });
            } else {
                await create.mutateAsync(body);
            }
            onOpenChange(false);
        } catch (error) {
            if (handleApiFormError(error, form.setError)) return;
            form.setError("root", { type: "server", message: formErrorMessage(error) });
        }
    };
    const pending = create.isPending || update.isPending;

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-lg">
                <DialogHeader className="flex flex-row items-center gap-3">
                    <div className="rounded-md bg-primary/10 p-2.5"><PlugZap className="size-5 text-primary" /></div>
                    <div className="text-left">
                        <DialogTitle className="text-base font-bold text-foreground">{isEdit ? "Ubah Client" : "Tambah Client"}</DialogTitle>
                        <DialogDescription className="text-[11px] text-muted-foreground">Domain hanya label identitas, bukan kontrol akses.</DialogDescription>
                    </div>
                </DialogHeader>
                <Form methods={form} onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-4">
                    <InputForm name="code" control={form.control} label="Kode" placeholder="pos_main" readOnly={isEdit} error={form.formState.errors.code} />
                    <InputForm name="name" control={form.control} label="Nama" placeholder="POS Toko" error={form.formState.errors.name} />
                    <InputForm name="domain" control={form.control} label="Domain (label)" placeholder="pos.contoh.co.id" error={form.formState.errors.domain} />
                    <TextareaForm name="description" control={form.control} label="Deskripsi" maxLength={500} error={form.formState.errors.description} />
                    {form.formState.errors.root?.message && <p role="alert" className="text-[11px] text-destructive">{form.formState.errors.root.message}</p>}
                    <DialogFooter>
                        <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Batal</Button>
                        <Button type="submit" variant="success" disabled={pending}>{pending ? "Menyimpan..." : isEdit ? "Simpan" : "Tambah"}</Button>
                    </DialogFooter>
                </Form>
            </DialogContent>
        </Dialog>
    );
}
