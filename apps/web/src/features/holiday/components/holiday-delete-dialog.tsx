import { ApiClientError } from "@/lib/api";
import { ConfirmDialog } from "@/components/ui/dialog/dialog.confirm";
import type { ResponseHolidayItemDTO } from "@ticketing/shared/holiday/holiday.schema";
import { holidayDateLabel } from "../holiday.labels";
import { useActionHoliday } from "../use.holiday";

interface Props {
    holiday: ResponseHolidayItemDTO;
    onOpenChange: (open: boolean) => void;
}

export function HolidayDeleteDialog({ holiday, onOpenChange }: Props) {
    const { remove } = useActionHoliday();

    const onConfirm = async () => {
        try {
            await remove.mutateAsync(holiday.date);
        } catch (error) {
            // A 404 means the date is gone already: the hook shows the toast and reloads, so the dialog closes.
            if (error instanceof ApiClientError && error.status === 404) return;
            throw error;
        }
    };

    return (
        <ConfirmDialog
            open
            onOpenChange={onOpenChange}
            title={`Hapus hari libur ${holidayDateLabel(holiday.date)}?`}
            description={`${holiday.name} tidak lagi dihitung sebagai hari libur. Target tiket yang sudah ada tidak berubah.`}
            confirmLabel="Hapus"
            variant="destructive"
            isPending={remove.isPending}
            onConfirm={onConfirm}
        />
    );
}
