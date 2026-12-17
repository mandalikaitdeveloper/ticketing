import { Pencil, Power, PowerOff } from "lucide-react";
import type { DataTableColumnDef } from "@/components/ui/table/table-features";
import { Button } from "@/components/ui/button";
import { StatusPill } from "@/components/ui/status-pill";
import { Can } from "@/components/auth/can";
import { cn } from "@/lib/utils";
import { PERMISSIONS } from "@/shared/permissions";
import type { ResponseCategoryItemDTO } from "@ticketing/shared/category/category.schema";

interface Props {
    /** Id of the row whose Nonaktifkan or Aktifkan runs now; other rows stay usable. */
    busyId: string | undefined;
    onEdit: (category: ResponseCategoryItemDTO) => void;
    onDeactivate: (category: ResponseCategoryItemDTO) => void;
    onActivate: (category: ResponseCategoryItemDTO) => void;
}

export const CategoryColumns = ({ busyId, onEdit, onDeactivate, onActivate }: Props): DataTableColumnDef<ResponseCategoryItemDTO>[] => [
    {
        id: "name",
        meta: { label: "KATEGORI" },
        header: () => <span className="text-[9px] uppercase">KATEGORI</span>,
        // The name is user input: React renders it as text (AB5).
        cell: ({ row }) => <span className="text-sm font-bold text-foreground">{row.original.name}</span>,
    },
    {
        id: "sort_order",
        meta: { label: "URUTAN" },
        header: () => <span className="block text-right text-[9px] uppercase">URUTAN</span>,
        cell: ({ row }) => <span className="block text-right text-sm tabular-nums">{row.original.sort_order}</span>,
    },
    {
        id: "status",
        meta: { label: "STATUS" },
        header: () => <span className="text-[9px] uppercase">STATUS</span>,
        cell: ({ row }) => (
            <StatusPill className={cn(row.original.is_active ? "border-success/25 bg-success/10 text-success" : "border-warning/25 bg-warning/10 text-warning")}>
                {row.original.is_active ? "Aktif" : "Nonaktif"}
            </StatusPill>
        ),
    },
    {
        id: "actions",
        meta: { label: "AKSI" },
        header: () => <span className="text-[9px] font-black uppercase">AKSI</span>,
        cell: ({ row }) => {
            const category = row.original;
            const busy = busyId === category.id;
            return (
                <Can perm={PERMISSIONS.ticketing.categoryManage}>
                    <div className="flex justify-end gap-2">
                        <Button variant="outline" size="xs" onClick={() => onEdit(category)} aria-label={`Ubah ${category.name}`}>
                            <Pencil aria-hidden="true" className="size-3.5" /> Ubah
                        </Button>
                        {category.is_active ? (
                            <Button variant="outline" size="xs" disabled={busy} onClick={() => onDeactivate(category)} aria-label={`Nonaktifkan ${category.name}`}>
                                <PowerOff aria-hidden="true" className="size-3.5" /> {busy ? "Memproses..." : "Nonaktifkan"}
                            </Button>
                        ) : (
                            <Button variant="outline" size="xs" disabled={busy} onClick={() => onActivate(category)} aria-label={`Aktifkan ${category.name}`}>
                                <Power aria-hidden="true" className="size-3.5" /> {busy ? "Memproses..." : "Aktifkan"}
                            </Button>
                        )}
                    </div>
                </Can>
            );
        },
    },
];
