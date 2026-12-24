import type { DataTableColumnDef } from "@/components/ui/table/table-features";
import { Badge } from "@/components/ui/badge";
import { ParseDate } from "@/lib/utils";
import type { LogActivity, ResponseActivityLogDTO } from "../../activity-log.schema";

const activityVariant = (
    activity: LogActivity,
): "default" | "destructive" | "secondary" | "outline" => {
    switch (activity) {
        case "CREATE":
            return "default";
        case "UPDATE":
            return "secondary";
        case "DELETE":
        case "CLEAN":
            return "destructive";
        default: // LOGIN / LOGOUT
            return "outline";
    }
};

export const ActivityLogColumns = (): DataTableColumnDef<ResponseActivityLogDTO>[] => [
    {
        id: "created_at",
        accessorKey: "created_at",
        header: "Waktu",
        meta: { label: "Waktu", date: true },
        cell: ({ row }) => (
            <span className="font-mono text-xs text-muted-foreground whitespace-nowrap">
                {ParseDate(row.original.created_at)} WIB
            </span>
        ),
    },
    {
        id: "activity",
        accessorKey: "activity",
        header: "Aktivitas",
        meta: { label: "Aktivitas", popIn: true },
        cell: ({ row }) => (
            <Badge variant={activityVariant(row.original.activity)} className="font-mono text-[10px]">
                {row.original.activity}
            </Badge>
        ),
    },
    {
        id: "email",
        accessorKey: "email",
        header: "Email",
        meta: { label: "Email", popIn: true },
        cell: ({ row }) => <span className="wrap-anywhere whitespace-normal">{row.original.email}</span>,
    },
    {
        id: "description",
        accessorKey: "description",
        header: "Deskripsi",
        meta: { label: "Deskripsi", getCellClassName: () => "whitespace-normal" },
        cell: ({ row }) => (
            <span className="line-clamp-2 max-w-md wrap-anywhere text-xs text-muted-foreground">
                {row.original.description}
            </span>
        ),
    },
];
