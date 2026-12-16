import { useMemo } from "react";
import { Link } from "@tanstack/react-router";
import type { QueryOutletListDTO, ResponseOutletDTO, ResponseOutletListDTO } from "@ticketing/shared/outlet/outlet.schema";
import { Badge } from "@/components/ui/badge";
import { DataTable } from "@/components/ui/table/data";
import { SortableHeader } from "@/components/ui/table/sortable";
import type { DataTableColumnDef } from "@/components/ui/table/table-features";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { formatWib } from "@/lib/utils";
import { OUTLET_TYPE_LABELS } from "../outlet.labels";
import { SupplierCell } from "./supplier-popover";

const EMPTY = "–";

type Sort = Pick<QueryOutletListDTO, "sortBy" | "sortOrder">;

// The header text and the column label are one string (F008). A sortable header is a button.
function OutletColumns(sort: Sort, onSort: (key: string) => void): DataTableColumnDef<ResponseOutletDTO>[] {
    const sortable = (label: string, key: QueryOutletListDTO["sortBy"]) => () => (
        <SortableHeader
            label={label}
            sortKey={key}
            activeSortBy={sort.sortBy}
            activeSortOrder={sort.sortOrder}
            onSort={onSort}
        />
    );
    const plain = (label: string) => () => <span className="text-[10px] font-bold">{label}</span>;

    return [
        {
            id: "code",
            meta: { label: "Kode" },
            enableHiding: false,
            header: sortable("Kode", "code"),
            cell: ({ row }) => (
                // No preload: a hover would send one detail read per row to the API and to ERP.
                <Link
                    to="/outlet/$code"
                    params={{ code: row.original.code }}
                    preload={false}
                    className="font-mono text-sm font-bold text-primary hover:underline"
                >
                    {row.original.code}
                </Link>
            ),
        },
        {
            id: "name",
            meta: { label: "Nama Outlet" },
            header: sortable("Nama Outlet", "name"),
            cell: ({ row }) => (
                <div className="flex min-w-0 flex-col">
                    <span className="truncate text-sm text-foreground">{row.original.name}</span>
                    <span className="truncate text-xs text-muted-foreground">{row.original.slug}</span>
                </div>
            ),
        },
        {
            id: "type",
            meta: { label: "Tipe" },
            header: sortable("Tipe", "type"),
            cell: ({ row }) => <Badge variant="outline">{OUTLET_TYPE_LABELS[row.original.type]}</Badge>,
        },
        {
            id: "suppliers",
            meta: { label: "Pemasok (FG)" },
            header: plain("Pemasok (FG)"),
            cell: ({ row }) => <SupplierCell suppliers={row.original.suppliers} />,
        },
        {
            id: "phone",
            meta: { label: "Telepon" },
            header: plain("Telepon"),
            cell: ({ row }) => <span className="text-sm tabular-nums">{row.original.phone || EMPTY}</span>,
        },
        {
            id: "updated_at",
            meta: { label: "Diperbarui" },
            header: sortable("Diperbarui", "updated_at"),
            cell: ({ row }) => (
                <Tooltip>
                    <TooltipTrigger asChild>
                        <span tabIndex={0} className="whitespace-nowrap text-sm tabular-nums text-muted-foreground">
                            {formatWib(row.original.updated_at)}
                        </span>
                    </TooltipTrigger>
                    <TooltipContent>Diperbarui</TooltipContent>
                </Tooltip>
            ),
        },
    ];
}

type Props = {
    data: ResponseOutletListDTO;
    sort: Sort;
    onSort: (key: string) => void;
    onPageChange: (page: number) => void;
    onPageSizeChange: (size: number) => void;
};

/** The list report table: one page from the API, server-side sort through the header buttons. */
export function OutletTable({ data, sort, onSort, onPageChange, onPageSizeChange }: Props) {
    const { sortBy, sortOrder } = sort;
    const columns = useMemo(() => OutletColumns({ sortBy, sortOrder }, onSort), [sortBy, sortOrder, onSort]);
    return (
        <DataTable
            tableId="outlet-table"
            columns={columns}
            data={data.items}
            page={data.page}
            pageSize={data.take}
            total={data.total}
            onPageChange={onPageChange}
            onPageSizeChange={onPageSizeChange}
            stickyFirstColumn
            getRowId={(row: ResponseOutletDTO) => row.slug}
        />
    );
}
