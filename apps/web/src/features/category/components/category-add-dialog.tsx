import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Tags } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Form } from "@/components/ui/form/main";
import { InputForm } from "@/components/ui/form/input";
import { apiErrorCode } from "@/lib/api";
import { handleApiFormError } from "@/lib/utils/error";
import {
    CategoryCreateFormSchema, formErrorMessage, isCategoryNameTaken, toCategoryCreateFormValues, toCategoryCreateRequest,
    type CategoryCreateFormValues,
} from "../category-form.schema";
import { useFormCategory } from "../use.category";

interface Props {
    onOpenChange: (open: boolean) => void;
}

// The parent mounts this dialog only while it is open, so each open starts with an empty form.
export function CategoryAddDialog({ onOpenChange }: Props) {
    const { create } = useFormCategory();
    const form = useForm<CategoryCreateFormValues>({
        resolver: zodResolver(CategoryCreateFormSchema),
        defaultValues: toCategoryCreateFormValues(),
    });

    const onSubmit = async (values: CategoryCreateFormValues) => {
        try {
            await create.mutateAsync(toCategoryCreateRequest(CategoryCreateFormSchema.parse(values)));
            onOpenChange(false);
        } catch (error) {
            if (isCategoryNameTaken(error)) {
                form.setError("name", { type: "server", message: "Nama kategori sudah dipakai." });
                return;
            }
            // The hook shows the toast for the limit (409). The dialog closes: the list reloads and hides the add action.
            if (apiErrorCode(error) === "CATEGORY_LIMIT_REACHED") {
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
                    <div className="rounded-md bg-primary/10 p-2.5"><Tags aria-hidden="true" className="size-5 text-primary" /></div>
                    <div className="text-left">
                        <DialogTitle className="text-base font-bold text-foreground">Tambah Kategori</DialogTitle>
                        <DialogDescription className="text-[11px] text-muted-foreground">Kosongkan Urutan untuk menaruh kategori di akhir.</DialogDescription>
                    </div>
                </DialogHeader>
                <Form methods={form} onSubmit={form.handleSubmit(onSubmit)} className="max-sm:flex max-sm:flex-1 max-sm:flex-col flex flex-col gap-4">
                    <InputForm name="name" control={form.control} label="Nama kategori" error={form.formState.errors.name} />
                    <InputForm name="sort_order" control={form.control} label="Urutan (opsional)" error={form.formState.errors.sort_order} />
                    {form.formState.errors.root?.message && <p role="alert" className="text-[11px] text-destructive">{form.formState.errors.root.message}</p>}
                    <DialogFooter>
                        <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Batal</Button>
                        <Button type="submit" variant="success" disabled={create.isPending}>{create.isPending ? "Menambahkan..." : "Tambah"}</Button>
                    </DialogFooter>
                </Form>
            </DialogContent>
        </Dialog>
    );
}
