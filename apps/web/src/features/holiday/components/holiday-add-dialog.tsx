import { parseISO } from "date-fns";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CalendarPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Form } from "@/components/ui/form/main";
import { InputForm } from "@/components/ui/form/input";
import { DatePickerForm } from "@/components/ui/form/date-picker";
import { handleApiFormError } from "@/lib/utils/error";
import {
    HolidayCreateFormSchema, formErrorMessage, holidayConflictMessage, holidayPickerMonth, toHolidayCreateFormValues, toHolidayCreateRequest,
    type HolidayCreateFormValues,
} from "../holiday-form.schema";
import { useFormHoliday } from "../use.holiday";

interface Props {
    /** The year of the list. The pickers open at its first month; without a year they open at today. */
    year?: number;
    onOpenChange: (open: boolean) => void;
}

// The parent mounts this dialog only while it is open, so each open starts with an empty form.
export function HolidayAddDialog({ year, onOpenChange }: Props) {
    const { create } = useFormHoliday();
    // A year that is not a finite number gives no month: the pickers open at today, as without the prop.
    const defaultMonth = year !== undefined && Number.isFinite(year) ? holidayPickerMonth(year) : undefined;
    const form = useForm<HolidayCreateFormValues>({
        resolver: zodResolver(HolidayCreateFormSchema),
        defaultValues: toHolidayCreateFormValues(),
    });
    // A range ends near its start: once a start date is picked, the end picker opens at that month.
    const startDate = form.watch("start_date");
    const endMonth = startDate ? parseISO(startDate) : defaultMonth;

    const onSubmit = async (values: HolidayCreateFormValues) => {
        try {
            await create.mutateAsync(toHolidayCreateRequest(HolidayCreateFormSchema.parse(values)));
            onOpenChange(false);
        } catch (error) {
            const conflict = holidayConflictMessage(error);
            if (conflict) {
                form.setError("start_date", { type: "server", message: conflict });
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
                    <div className="rounded-md bg-primary/10 p-2.5"><CalendarPlus aria-hidden="true" className="size-5 text-primary" /></div>
                    <div className="text-left">
                        <DialogTitle className="text-base font-bold text-foreground">Tambah Hari Libur</DialogTitle>
                        <DialogDescription className="text-[11px] text-muted-foreground">Satu tanggal atau rentang sampai 14 hari.</DialogDescription>
                    </div>
                </DialogHeader>
                <Form methods={form} onSubmit={form.handleSubmit(onSubmit)} className="max-sm:flex max-sm:flex-1 max-sm:flex-col flex flex-col gap-4">
                    <DatePickerForm name="start_date" control={form.control} label="Tanggal mulai" required defaultMonth={defaultMonth}
                        error={form.formState.errors.start_date} />
                    <DatePickerForm name="end_date" control={form.control} label="Tanggal selesai (opsional)" clearable defaultMonth={endMonth}
                        description="Satu tanggal atau rentang sampai 14 hari." error={form.formState.errors.end_date} />
                    <InputForm name="name" control={form.control} label="Nama hari libur" placeholder="Hari Raya Natal" error={form.formState.errors.name} />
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
