import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Form } from "@/components/ui/form/main";
import { InputForm } from "@/components/ui/form/input";
import { ApiClientError } from "@/lib/api";
import { handleApiFormError } from "@/lib/utils/error";
import type { ResponseCategoryItemDTO } from "@ticketing/shared/category/category.schema";
import {
    CategoryEditFormSchema, formErrorMessage, isCategoryNameTaken, toCategoryEditFormValues, toCategoryUpdateRequest,
    type CategoryEditFormValues,
} from "../category-form.schema";
import { useFormCategory } from "../use.category";

interface Props {
    category: ResponseCategoryItemDTO;
    onOpenChange: (open: boolean) => void;
}

// The parent mounts this dialog only while it is open, so the form starts with the saved values.
export function CategoryEditDialog({ category, onOpenChange }: Props) {
    const { update, notifyUnchanged } = useFormCategory();
    const form = useForm<CategoryEditFormValues>({
        resolver: zodResolver(CategoryEditFormSchema),
        defaultValues: toCategoryEditFormValues(category),
    });

    const onSubmit = async (values: CategoryEditFormValues) => {
        const body = toCategoryUpdateRequest(CategoryEditFormSchema.parse(values), category);
        if (Object.keys(body).length === 0) {
            notifyUnchanged();
            onOpenChange(false);
            return;
        }
        try {
            await update.mutateAsync({ id: category.id, body });
            onOpenChange(false);
        } catch (error) {
            if (isCategoryNameTaken(error)) {
                form.setError("name", { type: "server", message: "Nama kategori sudah dipakai." });
                return;
            }
            // A 404 is handled by the hook (toast and reload): the category is gone, so close the dialog.
            if (error instanceof ApiClientError && error.status === 404) {
                onOpenChange(false);
                return;
            }
            if (handleApiFormError(error, form.setError)) return;
            form.setError("root", { type: "server", message: formErrorMessage(error) });
        }
    };

    return (
        <Dialog open onOpenChange={onOpenChange}>
            <DialogContent fullScreenBelowSm className="sm:max-w-lg">
                <DialogHeader className="flex flex-row items-center gap-3">
                    <div className="rounded-md bg-primary/10 p-2.5"><Pencil aria-hidden="true" className="size-5 text-primary" /></div>
                    <div className="text-left">
                        <DialogTitle className="text-base font-bold text-foreground">Ubah Kategori</DialogTitle>
                        <DialogDescription className="text-[11px] text-muted-foreground">Nama baru juga tampil di tiket lama.</DialogDescription>
                    </div>
                </DialogHeader>
                <Form methods={form} onSubmit={form.handleSubmit(onSubmit)} className="max-sm:flex max-sm:flex-1 max-sm:flex-col flex flex-col gap-4">
                    <InputForm name="name" control={form.control} label="Nama kategori" error={form.formState.errors.name} />
                    <InputForm name="sort_order" control={form.control} label="Urutan" error={form.formState.errors.sort_order} />
                    {form.formState.errors.root?.message && <p role="alert" className="text-[11px] text-destructive">{form.formState.errors.root.message}</p>}
                    <DialogFooter>
                        <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Batal</Button>
                        <Button type="submit" variant="success" disabled={update.isPending}>{update.isPending ? "Menyimpan..." : "Simpan"}</Button>
                    </DialogFooter>
                </Form>
            </DialogContent>
        </Dialog>
    );
}
