import { zodResolver } from "@hookform/resolvers/zod";
import { useSetAtom } from "jotai";
import { useForm } from "react-hook-form";
import {
    RequestDepartmentSchema, type RequestDepartmentDTO, type ResponseDepartmentDTO,
} from "@ticketing/shared/department/department.schema";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Form } from "@/components/ui/form/main";
import { InputForm } from "@/components/ui/form/input";
import { ApiClientError } from "@/lib/api";
import { handleApiFormError } from "@/lib/utils/error";
import { errorAtom } from "@/shared/store";
import { useFormDepartment } from "../use.department";

interface DepartmentRenameDialogProps {
    department: ResponseDepartmentDTO;
    onClose: () => void;
    onCloseAutoFocus?: (event: Event) => void;
}

export function DepartmentRenameDialog({ department, onClose, onCloseAutoFocus }: DepartmentRenameDialogProps) {
    const mutation = useFormDepartment(department.slug);
    const setErrorToast = useSetAtom(errorAtom);
    const form = useForm<RequestDepartmentDTO>({
        resolver: zodResolver(RequestDepartmentSchema),
        defaultValues: { display_name: department.display_name ?? "" },
    });
    const fieldError = form.formState.errors.display_name;
    const busy = form.formState.isSubmitting || mutation.isPending;

    async function save(body: RequestDepartmentDTO) {
        if (mutation.isPending) return;
        try {
            await mutation.mutateAsync(body);
            onClose();
        } catch (error) {
            if (error instanceof ApiClientError && error.status === 403) return;
            if (handleApiFormError(error, form.setError)) return;
            if (error instanceof ApiClientError && error.status === 404) {
                setErrorToast({ message: "Departemen tidak ditemukan. Muat ulang daftar." });
                onClose();
                return;
            }
            form.setError("root", { message: "Nama departemen tidak dapat disimpan. Coba lagi." });
        }
    }

    return (
        <Dialog open onOpenChange={(open) => { if (!open && !busy) onClose(); }}>
            <DialogContent fullScreenBelowSm className="sm:max-w-md" showCloseButton={!busy} onCloseAutoFocus={onCloseAutoFocus}>
                <DialogHeader>
                    <DialogTitle>Ubah Nama Departemen</DialogTitle>
                    <DialogDescription className="break-all">Kode: {department.slug}</DialogDescription>
                </DialogHeader>
                <Form methods={form} noValidate onSubmit={form.handleSubmit(save)} className="max-sm:flex max-sm:flex-1 max-sm:flex-col flex flex-col gap-4">
                    <InputForm name="display_name" control={form.control} label="Nama departemen" required
                        readOnly={busy} aria-invalid={Boolean(fieldError)}
                        error={fieldError?.type === "too_small" ? { message: "Nama Departemen wajib diisi." } : fieldError} />
                    {form.formState.errors.root?.message && (
                        <p role="alert" className="text-sm text-destructive">{form.formState.errors.root.message}</p>
                    )}
                    <DialogFooter>
                        <Button type="button" variant="outline" onClick={onClose} disabled={busy}>Batal</Button>
                        <Button type="submit" variant="success" disabled={busy}>{busy ? "Menyimpan..." : "Simpan"}</Button>
                    </DialogFooter>
                </Form>
            </DialogContent>
        </Dialog>
    );
}
