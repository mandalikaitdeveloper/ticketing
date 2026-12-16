import { useCallback, useMemo, useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import type {
    ResponseFgGroupingItemDTO,
    ResponseFgGroupingMemberDTO,
} from "@ticketing/shared/fg-grouping/fg-grouping.schema";
import { Button } from "@/components/ui/button";
import { DataTable } from "@/components/ui/table/data";
import type { DataTableColumnDef } from "@/components/ui/table/table-features";
import { FinishedGoodsStatusBadge } from "@/features/finished-goods/components/table/columns";
import { formatNumber } from "@/lib/utils";
import { fgGroupingRoleLabel } from "../fg-grouping.labels";
import { groupTitle, isTruncated } from "../fg-grouping.utils";

// One DataTable row per visible line: a group header, a member, or the truncation note of a section.
// The header and the note render as full-width rows (DataTable `renderFullWidthRow`).
type GroupHeaderRow = { type: "header"; key: string; item: ResponseFgGroupingItemDTO; expanded: boolean };
type MemberRow = { type: "member"; key: string; member: ResponseFgGroupingMemberDTO };
type NoteRow = { type: "note"; key: string; item: ResponseFgGroupingItemDTO };
type TableRow = GroupHeaderRow | MemberRow | NoteRow;

// The id is unique per group. The ungrouped section has none and appears once per page.
const sectionKey = (item: ResponseFgGroupingItemDTO): string => item.id ?? "ungrouped";

/** Flatten the sections into table rows. A collapsed section keeps only its header row. */
function toRows(items: readonly ResponseFgGroupingItemDTO[], collapsed: ReadonlySet<string>): TableRow[] {
    return items.flatMap((item) => {
        const key = sectionKey(item);
        const expanded = !collapsed.has(key);
        const rows: TableRow[] = [{ type: "header", key: `header:${key}`, item, expanded }];
        if (!expanded) return rows;
        for (const member of item.members) rows.push({ type: "member", key: `member:${key}:${member.slug}`, member });
        if (isTruncated(item)) rows.push({ type: "note", key: `note:${key}`, item });
        return rows;
    });
}

const headerLabel = (label: string) => () => <span className="text-[9px] uppercase">{label}</span>;

// Module constant: the table memoizes its rows on a stable column list.
const COLUMNS: DataTableColumnDef<TableRow>[] = [
    {
        id: "code",
        meta: { label: "KODE" },
        enableHiding: false,
        header: headerLabel("Kode"),
        cell: ({ row }) =>
            row.original.type === "member" ? (
                <span className="font-mono text-sm font-bold text-foreground">{row.original.member.code}</span>
            ) : null,
    },
    {
        id: "name",
        meta: { label: "NAMA PRODUK" },
        header: headerLabel("Nama Produk"),
        cell: ({ row }) =>
            row.original.type === "member" ? <span className="text-sm text-foreground">{row.original.member.name}</span> : null,
    },
    {
        id: "role",
        meta: { label: "ROLE" },
        header: headerLabel("Role"),
        cell: ({ row }) =>
            row.original.type === "member" ? <span className="text-sm">{fgGroupingRoleLabel(row.original.member.role)}</span> : null,
    },
    {
        id: "status",
        meta: { label: "STATUS" },
        header: headerLabel("Status"),
        cell: ({ row }) =>
            row.original.type === "member" ? <FinishedGoodsStatusBadge status={row.original.member.status} /> : null,
    },
];

type Props = {
    items: readonly ResponseFgGroupingItemDTO[];
    page: number;
    take: number;
    total: number;
    onPageChange: (page: number) => void;
    onPageSizeChange: (take: number) => void;
};

// Page sizes of docs/modules/fg-grouping/ui.md (README Assumptions).
const PAGE_SIZES = [10, 25, 50, 100];

/**
 * Grouped list of FG Grouping on the shared DataTable: group header rows span every column, the
 * Kode column stays at the left edge (`stickyFirstColumn`, DS-W), and the rows are virtualized, so a
 * page of up to 5,000 members renders only the rows in view. Every section starts expanded. The
 * collapsed state is local and is not kept in the URL.
 */
export function FgGroupingTable({ items, page, take, total, onPageChange, onPageSizeChange }: Props) {
    const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(() => new Set());

    const toggle = useCallback(
        (key: string) =>
            setCollapsed((current) => {
                const next = new Set(current);
                if (!next.delete(key)) next.add(key);
                return next;
            }),
        [],
    );

    const rows = useMemo(() => toRows(items, collapsed), [items, collapsed]);

    const renderFullWidthRow = useCallback(
        (row: TableRow) => {
            if (row.type === "member") return undefined;
            if (row.type === "note") {
                return (
                    <span className="block px-4 py-3 text-xs text-muted-foreground">
                        {`Menampilkan ${formatNumber(row.item.members.length)} dari ${formatNumber(row.item.member_count)} FG. Gunakan pencarian untuk mempersempit.`}
                    </span>
                );
            }
            const Chevron = row.expanded ? ChevronDown : ChevronRight;
            return (
                <Button
                    variant="ghost"
                    className="h-auto w-fit justify-start gap-2 rounded-none bg-muted px-4 py-2 text-left text-sm"
                    aria-expanded={row.expanded}
                    onClick={() => toggle(sectionKey(row.item))}
                >
                    <Chevron aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
                    <span className="font-semibold text-foreground">{groupTitle(row.item)}</span>
                    <span className="font-normal tabular-nums text-muted-foreground">
                        — {formatNumber(row.item.member_count)} FG
                    </span>
                </Button>
            );
        },
        [toggle],
    );

    return (
        <DataTable
            tableId="fg-grouping-table"
            columns={COLUMNS}
            data={rows}
            page={page}
            pageSize={take}
            total={total}
            pageLength={PAGE_SIZES}
            onPageChange={onPageChange}
            onPageSizeChange={onPageSizeChange}
            getRowId={(row) => row.key}
            renderFullWidthRow={renderFullWidthRow}
            enableReorder={false}
            persistState={false}
            stickyFirstColumn
        />
    );
}
