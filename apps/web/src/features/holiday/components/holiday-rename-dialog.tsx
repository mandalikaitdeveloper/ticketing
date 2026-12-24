import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Form } from "@/components/ui/form/main";
import { InputForm } from "@/components/ui/form/input";
import { ApiClientError } from "@/lib/api";
import { handleApiFormError } from "@/lib/utils/error";
import { RequestHolidayRenameSchema, type RequestHolidayRenameDTO, type ResponseHolidayItemDTO } from "@ticketing/shared/holiday/holiday.schema";
import { formErrorMessage } from "../holiday-form.schema";
import { holidayDateLabel } from "../holiday.labels";
import { useFormHoliday } from "../use.holiday";

interface Props {
    holiday: ResponseHolidayItemDTO;
    onOpenChange: (open: boolean) => void;
}

// The parent mounts this dialog only while it is open, so the form starts with the current name.
export function HolidayRenameDialog({ holiday, onOpenChange }: Props) {
    const { rename } = useFormHoliday();
    const form = useForm<RequestHolidayRenameDTO>({
        resolver: zodResolver(RequestHolidayRenameSchema),
        defaultValues: { name: holiday.name },
    });

    const onSubmit = async (values: RequestHolidayRenameDTO) => {
        try {
            await rename.mutateAsync({ date: holiday.date, body: RequestHolidayRenameSchema.parse(values) });
            onOpenChange(false);
        } catch (error) {
            // A 404 is handled by the hook (toast and reload): the date is gone, so close the dialog.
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
                        <DialogTitle className="text-base font-bold text-foreground">Ubah Nama Hari Libur</DialogTitle>
                        <DialogDescription className="text-[11px] text-muted-foreground">Tanggal: {holidayDateLabel(holiday.date)}</DialogDescription>
                    </div>
                </DialogHeader>
                <Form methods={form} onSubmit={form.handleSubmit(onSubmit)} className="max-sm:flex max-sm:flex-1 max-sm:flex-col flex flex-col gap-4">
                    <InputForm name="name" control={form.control} label="Nama hari libur" error={form.formState.errors.name} />
                    {form.formState.errors.root?.message && <p role="alert" className="text-[11px] text-destructive">{form.formState.errors.root.message}</p>}
                    <DialogFooter>
                        <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Batal</Button>
                        <Button type="submit" variant="success" disabled={rename.isPending}>{rename.isPending ? "Menyimpan..." : "Simpan"}</Button>
                    </DialogFooter>
                </Form>
            </DialogContent>
        </Dialog>
    );
}
