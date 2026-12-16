import type { DataTableColumnDef } from "@/components/ui/table/table-features";
import type { ResponseFinishedGoodsDTO } from "@ticketing/shared/finished-goods/finished-goods.schema";
import { Badge } from "@/components/ui/badge";
import { cn, formatNumber } from "@/lib/utils";
import { finishedGoodsStatusLabel, type FinishedGoodsStatusTone } from "../../finished-goods.labels";

const TONE_CLASS: Record<Exclude<FinishedGoodsStatusTone, "secondary">, string> = {
    warning: "border-warning/25 bg-warning/10 text-warning",
    success: "border-success/25 bg-success/10 text-success",
    info: "border-info/25 bg-info/10 text-info",
    destructive: "border-destructive/25 bg-destructive/10 text-destructive",
};

export function FinishedGoodsStatusBadge({ status }: { status: string }) {
    const { label, tone } = finishedGoodsStatusLabel(status);
    if (tone === "secondary") return <Badge variant="secondary">{label}</Badge>;
    return (
        <Badge variant="outline" className={cn(TONE_CLASS[tone])}>
            {label}
        </Badge>
    );
}

const header = (label: string, align?: "right") => () => (
    <span className={cn("text-[9px] uppercase", align === "right" && "block text-right")}>{label}</span>
);

const EMPTY = "—";

// Order follows the ERP Daftar Produk: Kode, Nama, Ukuran, UOM, Gender, Others, Status, Kategori.
export const FinishedGoodsColumns = (): DataTableColumnDef<ResponseFinishedGoodsDTO>[] => [
    {
        id: "code",
        meta: { label: "KODE" },
        enableHiding: false,
        header: header("KODE"),
        cell: ({ row }) => <span className="font-mono text-sm font-bold text-foreground">{row.original.code}</span>,
    },
    {
        id: "name",
        meta: { label: "NAMA" },
        header: header("NAMA"),
        cell: ({ row }) => <span className="text-sm text-foreground">{row.original.name}</span>,
    },
    {
        id: "size",
        meta: { label: "UKURAN" },
        header: header("UKURAN", "right"),
        cell: ({ row }) => (
            <span className="block text-right text-sm tabular-nums">
                {row.original.size === null ? EMPTY : formatNumber(row.original.size)}
            </span>
        ),
    },
    {
        id: "unit",
        meta: { label: "UOM" },
        header: header("UOM"),
        cell: ({ row }) => <span className="text-sm">{row.original.unit ?? EMPTY}</span>,
    },
    {
        id: "gender",
        meta: { label: "GENDER" },
        header: header("GENDER"),
        cell: ({ row }) => <span className="text-sm">{row.original.gender}</span>,
    },
    {
        id: "is_others",
        meta: { label: "OTHERS" },
        header: header("OTHERS"),
        cell: ({ row }) => <span className="text-sm">{row.original.is_others ? "Ya" : "Tidak"}</span>,
    },
    {
        id: "status",
        meta: { label: "STATUS" },
        header: header("STATUS"),
        cell: ({ row }) => <FinishedGoodsStatusBadge status={row.original.status} />,
    },
    {
        id: "category",
        meta: { label: "KATEGORI" },
        header: header("KATEGORI"),
        cell: ({ row }) => <span className="text-sm text-muted-foreground">{row.original.category ?? EMPTY}</span>,
    },
];
