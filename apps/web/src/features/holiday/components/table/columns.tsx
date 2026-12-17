import { Pencil, Trash2 } from "lucide-react";
import type { DataTableColumnDef } from "@/components/ui/table/table-features";
import { Button } from "@/components/ui/button";
import { Can } from "@/components/auth/can";
import { PERMISSIONS } from "@/shared/permissions";
import type { ResponseHolidayItemDTO } from "@ticketing/shared/holiday/holiday.schema";
import { holidayDateLabel } from "../../holiday.labels";

interface Props {
    onRename: (holiday: ResponseHolidayItemDTO) => void;
    onDelete: (holiday: ResponseHolidayItemDTO) => void;
}

export const HolidayColumns = ({ onRename, onDelete }: Props): DataTableColumnDef<ResponseHolidayItemDTO>[] => [
    {
        id: "date",
        meta: { label: "TANGGAL" },
        header: () => <span className="text-[9px] uppercase">TANGGAL</span>,
        cell: ({ row }) => <span className="text-sm font-bold text-foreground">{holidayDateLabel(row.original.date)}</span>,
    },
    {
        id: "name",
        meta: { label: "NAMA" },
        header: () => <span className="text-[9px] uppercase">NAMA</span>,
        // The name is user input: React renders it as text (AB5).
        cell: ({ row }) => <span className="text-sm text-foreground">{row.original.name}</span>,
    },
    {
        id: "actions",
        meta: { label: "AKSI" },
        header: () => <span className="text-[9px] font-black uppercase">AKSI</span>,
        cell: ({ row }) => (
            <Can perm={PERMISSIONS.ticketing.holidayManage}>
                <div className="flex justify-end gap-2">
                    <Button variant="outline" size="xs" onClick={() => onRename(row.original)}
                        aria-label={`Ubah Nama ${holidayDateLabel(row.original.date)}`}>
                        <Pencil aria-hidden="true" className="size-3.5" /> Ubah Nama
                    </Button>
                    <Button variant="outline" size="xs" className="border-destructive/40 text-destructive hover:text-destructive"
                        onClick={() => onDelete(row.original)} aria-label={`Hapus ${holidayDateLabel(row.original.date)}`}>
                        <Trash2 aria-hidden="true" className="size-3.5" /> Hapus
                    </Button>
                </div>
            </Can>
        ),
    },
];
