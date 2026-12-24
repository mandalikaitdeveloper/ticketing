import { useEffect, useRef, useState, useMemo } from "react";
import {
    type ColumnOrderState,
    type ColumnVisibilityState,
    type ExpandedState,
    type OnChangeFn,
    type RowData,
    type RowSelectionState,
    type Updater,
    useTable,
} from "@tanstack/react-table";
import { measureElement as measureVirtualRow, useVirtualizer } from "@tanstack/react-virtual";
import { ArrowRightLeft as SwipeIcon } from "lucide-react";

import { Checkbox } from "@/components/ui/checkbox";

import { ColumnSettings } from "./column-settings";
import { DataTableGrid } from "./data-table-grid";
import { dataTableFeatures, type DataTableColumnDef } from "./table-features";
import { leafColumnIds, normalizePinning, type PinPreference } from "./column-pinning";
import { useColumnPinning, usePinnedColumnLayout } from "./use-column-pinning";
import { DataTablePagination } from "./data-table-pagination";
import { useLocalStorage } from "@/hooks/use-local-storage";

interface DataTableProps<TData extends RowData> {
    tableId?: string;
    /** TanStack Table 9 types `columns` with the default cell value type, so a column keeps `TValue` unknown (ADR 0010). */
    columns: DataTableColumnDef<TData>[];
    data: TData[];
    page: number;
    pageSize: number;
    total: number;
    onPageChange: (page: number) => void;
    onPageSizeChange: (size: number) => void;
    pageLength?: number[];
    state?: {
        columnVisibility?: ColumnVisibilityState;
    };
    onColumnVisibilityChange?: OnChangeFn<ColumnVisibilityState>;
    enableMultiSelect?: boolean;
    getRowId?: (row: TData, index: number, parent?: unknown) => string;
    rowSelection?: RowSelectionState;
    onRowSelectionChange?: (updater: Updater<RowSelectionState>) => void;
    sorting?: { id: string; desc: boolean } | null;
    onSortingChange?: (id: string, desc: boolean) => void;
    columnOrder?: ColumnOrderState;
    onColumnOrderChange?: (order: ColumnOrderState) => void;
    /** Actual rendered column order after visibility, reordering and pinning. */
    onVisibleColumnIdsChange?: (ids: string[]) => void;
    /** Render the table toolbar with its existing column settings control. */
    renderToolbar?: (columnSettings: React.ReactNode) => React.ReactNode;
    enableReorder?: boolean;
    persistState?: boolean;
    /** Pins of a browser without saved pins, and of "Reset ke Default". Pass a module constant. */
    defaultPinning?: PinPreference;
    /** Show the column pin controls in the headers. Defaults to true. */
    showPinControls?: boolean;
    popInThreshold?: number;
    selectedCount?: number;
    renderSelectedActions?: (selectedRows: TData[]) => React.ReactNode;
    /** When provided, table enables row expansion. Function returns React node to render
     *  beneath the row when expanded. Backward-compatible: omitting keeps default behavior. */
    renderSubComponent?: (row: TData) => React.ReactNode;
    showFooter?: boolean;
    showPagination?: boolean;
    stickyFirstColumn?: boolean;
    /**
     * Optional full-width rows (plan amendment A1). A row for which it returns content renders one
     * cell over every visible column, sticky at the left edge, and stays virtualized and measured.
     * Other rows render normally. Pass a stable function (module constant or `useCallback`).
     */
    renderFullWidthRow?: (row: TData) => React.ReactNode | undefined;
    /** Render only the rows inside the scroll viewport (default on). Ignored with `renderSubComponent`. */
    virtualize?: boolean;
}

/** Row height estimate until the first row is measured; then that height estimates unseen rows. */
const VIRTUAL_ROW_ESTIMATE = 41;
/** Matches the scroll container's 600px upper bound so the first render already shows a window of rows. */
const VIRTUAL_INITIAL_RECT = { width: 0, height: 600 };

const isColumnOrderState = (value: unknown): value is ColumnOrderState =>
    Array.isArray(value) && value.every((columnId) => typeof columnId === "string");

const isVisibilityState = (value: unknown): value is ColumnVisibilityState =>
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    Object.values(value).every((isVisible) => typeof isVisible === "boolean");

/** Keep 'select' pinned to the front of any column order. */
const withSelectFirst = (order: ColumnOrderState): ColumnOrderState =>
    order.includes("select") ? ["select", ...order.filter((id) => id !== "select")] : order;

/** Remounts per tableId so each table starts from its own saved preferences. */
export function DataTable<TData extends RowData>(props: DataTableProps<TData>) {
    return <DataTableView key={props.tableId} {...props} />;
}

function DataTableView<TData extends RowData>({
    tableId,
    columns: userColumns,
    data,
    page,
    pageSize,
    total,
    onPageChange,
    onPageSizeChange,
    state: externalState,
    onColumnVisibilityChange: externalOnColumnVisibilityChange,
    pageLength,
    enableMultiSelect = false,
    getRowId,
    rowSelection: controlledRowSelection,
    onRowSelectionChange,
    sorting,
    onSortingChange,
    renderToolbar,
    enableReorder = true,
    persistState = true,
    defaultPinning,
    showPinControls = true,
    popInThreshold,
    renderSelectedActions,
    selectedCount,
    renderSubComponent,
    onVisibleColumnIdsChange,
    showFooter = false,
    showPagination = true,
    stickyFirstColumn = false,
    virtualize = true,
    renderFullWidthRow,
}: DataTableProps<TData>) {
    const { pinning, isReady: pinningReady, setPinning, reset: resetPinning } = useColumnPinning(tableId, persistState, defaultPinning);
    const containerRef = useRef<HTMLDivElement>(null);
    const [containerWidth, setContainerWidth] = useState(0);
    const popIn = popInThreshold !== undefined && (containerWidth <= 0 || containerWidth < popInThreshold);
    useEffect(() => {
        const container = containerRef.current;
        if (popInThreshold === undefined || !container || typeof ResizeObserver === "undefined") return;
        const observer = new ResizeObserver(([entry]) => {
            if (entry) setContainerWidth(entry.contentRect.width);
        });
        observer.observe(container);
        return () => observer.disconnect();
    }, [popInThreshold]);
    const [isOverflowing, setIsOverflowing] = useState(false);
    const [internalRowSelection, setInternalRowSelection] = useState<RowSelectionState>({});
    const [expanded, setExpanded] = useState<ExpandedState>({});

    const fallbackId = useRef(Math.random().toString(36).substring(7)).current;

    // Persistence
    const [persistedVisibility, setPersistedVisibility] = persistState
        ? useLocalStorage<ColumnVisibilityState>(
              tableId ? `${tableId}-visibility` : `unpersisted-vis-${fallbackId}`,
              externalState?.columnVisibility || {},
              isVisibilityState,
          )
        : [{} as ColumnVisibilityState, () => {}];
    const [localOrder, setLocalOrder] = useState<ColumnOrderState>([]);
    // The saved order may hold ids of columns not rendered yet (data-driven columns);
    // `columnOrder` is its projection onto the current columns.
    const [savedOrder, setSavedOrder] = persistState
        ? useLocalStorage<ColumnOrderState>(
              tableId ? `${tableId}-order` : `unpersisted-ord-${fallbackId}`,
              [],
              isColumnOrderState,
          )
        : [localOrder, setLocalOrder];

    const [columnVisibility, setColumnVisibility] = useState<ColumnVisibilityState>(persistedVisibility);
    const [columnOrder, setColumnOrder] = useState<ColumnOrderState>(() => withSelectFirst(enableReorder ? savedOrder : []));

    // Sync with persistence ONLY if fully controlled by parent
    useEffect(() => {
        if (externalState?.columnVisibility !== undefined && externalOnColumnVisibilityChange) {
            setColumnVisibility(externalState.columnVisibility);
        }
    }, [externalState?.columnVisibility, externalOnColumnVisibilityChange]);

    useEffect(() => {
        if (tableId) {
            setPersistedVisibility(columnVisibility);
        }
    }, [columnVisibility, tableId]);

    const totalPages = Math.max(1, Math.ceil(total / pageSize));

    const rowSelection =
        controlledRowSelection !== undefined ? controlledRowSelection : internalRowSelection;
    const effectiveSelectedCount = selectedCount ?? Object.values(rowSelection).filter((selected) => selected === true).length;
    const setRowSelection = onRowSelectionChange ?? setInternalRowSelection;

    const columns = useMemo(() => {
        let baseColumns = [...userColumns];

        // If multi-select is disabled, ensure no 'select' column exists
        if (!enableMultiSelect) {
            return baseColumns.filter((col) => col.id !== "select");
        }

        // Prevent duplicate 'select' column if it already exists in userColumns
        const hasSelectColumn = baseColumns.some((col) => col.id === "select");
        if (hasSelectColumn) return baseColumns;

        const selectColumn: DataTableColumnDef<TData> = {
            id: "select",
            header: ({ table }) => (
                <Checkbox
                    checked={
                        table.getIsAllPageRowsSelected()
                            ? true
                            : table.getIsSomePageRowsSelected()
                              ? "indeterminate"
                              : false
                    }
                    onCheckedChange={(value) => table.toggleAllPageRowsSelected(!!value)}
                    aria-label="Pilih semua"
                    className="translate-y-[2px]"
                />
            ),
            cell: ({ row }) => (
                <Checkbox
                    checked={row.getIsSelected()}
                    onCheckedChange={(value) => row.toggleSelected(!!value)}
                    aria-label="Pilih baris"
                    className="translate-y-[2px]"
                />
            ),
            enableSorting: false,
            enableHiding: false,
        };

        return [selectColumn, ...baseColumns];
    }, [userColumns, enableMultiSelect]);

    // User reorder: saved ids of columns not rendered right now stay in the saved order.
    const updateColumnOrder = (updater: Updater<ColumnOrderState>) => {
        const next = withSelectFirst(typeof updater === "function" ? updater(columnOrder) : updater);
        setColumnOrder(next);
        if (enableReorder) setSavedOrder([...next, ...savedOrder.filter((id) => !next.includes(id))]);
    };

    // Normalized before the table hook, so no table state is written during render (ADR 0010).
    const leafIds = leafColumnIds(columns, columnOrder);
    const lowPriorityIds = useMemo(() => {
        const collect = (definitions: readonly DataTableColumnDef<TData>[]): DataTableColumnDef<TData>[] =>
            definitions.flatMap((column) => {
                if ("columns" in column && column.columns?.length) return collect(column.columns);
                return column.meta?.popIn ? [column] : [];
            });
        return leafColumnIds(collect(columns), columnOrder);
    }, [columns, columnOrder]);
    const pinnableIds = leafIds.filter((id) => !lowPriorityIds.includes(id));
    const normalizedPinning = normalizePinning(pinning, pinnableIds, enableMultiSelect);
    const pagination = { pageIndex: page - 1, pageSize };
    const popInColumnIds = useMemo(() => popIn
        ? lowPriorityIds.filter((id) => columnVisibility[id] !== false)
        : [], [popIn, lowPriorityIds, columnVisibility]);
    const gridVisibility = useMemo(() => popInColumnIds.length
        ? { ...columnVisibility, ...Object.fromEntries(popInColumnIds.map((id) => [id, false])) }
        : columnVisibility, [columnVisibility, popInColumnIds]);

    const table = useTable({
        features: dataTableFeatures,
        data,
        columns,
        manualPagination: true,
        manualSorting: true,
        pageCount: totalPages,
        state: {
            pagination,
            columnVisibility: gridVisibility,
            columnOrder,
            columnPinning: normalizedPinning,
            rowSelection,
            sorting: sorting ? [{ id: sorting.id, desc: sorting.desc }] : [],
            ...(renderSubComponent && { expanded }),
        },
        ...(renderSubComponent && {
            onExpandedChange: setExpanded,
            getRowCanExpand: () => true,
        }),
        onColumnPinningChange: setPinning,
        enableRowSelection: enableMultiSelect,
        onRowSelectionChange: setRowSelection,
        onSortingChange: (updater) => {
            const next =
                typeof updater === "function"
                    ? updater(sorting ? [{ id: sorting.id, desc: sorting.desc }] : [])
                    : updater;
            if (next.length > 0) {
                onSortingChange?.(next[0].id, next[0].desc);
            } else {
                // If sorting cleared
                onSortingChange?.("", false);
            }
        },
        onColumnVisibilityChange: (updater) => {
            const next = typeof updater === "function" ? updater(columnVisibility) : updater;
            setColumnVisibility(next);
            externalOnColumnVisibilityChange?.(updater);
        },
        onColumnOrderChange: updateColumnOrder,
        getRowId,
        onPaginationChange: (updater) => {
            const next = typeof updater === "function" ? updater(pagination) : updater;
            if (next.pageIndex !== page - 1) onPageChange(next.pageIndex + 1);
            if (next.pageSize !== pageSize) onPageSizeChange(next.pageSize);
        },
    });

    const pinSignature = JSON.stringify([normalizedPinning, lowPriorityIds]);
    // Persist the normalized pins, keeping saved pins of columns not rendered yet.
    useEffect(() => {
        if (!pinningReady) return;
        const rendered = new Set(leafIds);
        setPinning((saved) => ({
            start: [...normalizedPinning.start, ...saved.start.filter((id) => !rendered.has(id))],
            end: [...normalizedPinning.end, ...saved.end.filter((id) => !rendered.has(id))],
        }));
    }, [pinSignature, setPinning, pinningReady]);
    const rows = table.getRowModel().rows;
    const measuredRowHeight = useRef<number | undefined>(undefined);
    const rowVirtualizer = useVirtualizer({
        count: virtualize && !popIn && !renderSubComponent ? rows.length : 0,
        getScrollElement: () => containerRef.current,
        estimateSize: () => measuredRowHeight.current ?? VIRTUAL_ROW_ESTIMATE,
        measureElement: (element, entry, instance) => {
            const height = measureVirtualRow(element, entry, instance);
            if (height > 0) measuredRowHeight.current ??= height;
            return height;
        },
        initialRect: VIRTUAL_INITIAL_RECT,
        overscan: 10,
    });
    const virtualItems = rowVirtualizer.getVirtualItems();
    // A container without measured height (e.g. hidden) yields no items: render every row instead.
    const isVirtual = virtualItems.length > 0;
    const virtualRows = isVirtual ? {
        items: virtualItems,
        paddingTop: virtualItems[0]?.start ?? 0,
        paddingBottom: rowVirtualizer.getTotalSize() - (virtualItems.at(-1)?.end ?? 0),
        measureElement: rowVirtualizer.measureElement,
    } : undefined;
    // Pin offsets are written per cell, so newly rendered virtual rows need a re-measure.
    const virtualRange = isVirtual ? `${virtualItems[0]?.index ?? 0}-${virtualItems.at(-1)?.index ?? 0}` : "";
    const layoutRevision = JSON.stringify([columnOrder, gridVisibility, page, virtualRange, stickyFirstColumn]);
    const visibleColumnIds = table.getHeaderGroups().at(-1)?.headers.map((header) => header.column.id) ?? [];
    const visibleColumnSignature = visibleColumnIds.join("|");
    useEffect(() => {
        onVisibleColumnIdsChange?.(visibleColumnIds);
    }, [visibleColumnSignature, onVisibleColumnIdsChange]);
    usePinnedColumnLayout(containerRef, normalizedPinning, layoutRevision, data);

    useEffect(() => {
        if (!containerRef.current) return;
        const { scrollWidth, clientWidth } = containerRef.current;
        setIsOverflowing(scrollWidth > clientWidth);
    }, [data, columns, gridVisibility, containerWidth]);

    // Project the saved order onto the actual columns (handling added/removed columns like 'select');
    // columns without a saved position are appended. Never writes back, so late columns keep their place.
    useEffect(() => {
        const allColumnIds = table.getAllLeafColumns().map((c) => c.id);
        const base = enableReorder ? savedOrder.filter((id) => allColumnIds.includes(id)) : [];
        const next = withSelectFirst([...base, ...allColumnIds.filter((id) => !base.includes(id))]);
        setColumnOrder((prevOrder) => (prevOrder.join("\u0000") === next.join("\u0000") ? prevOrder : next));
    }, [columns, enableMultiSelect, enableReorder, savedOrder]);

    const columnSettings = (
        <ColumnSettings table={table} columnOrder={columnOrder} columnVisibility={columnVisibility} enableReorder={enableReorder}
            compactTrigger={Boolean(renderToolbar)}
            onOrderChange={updateColumnOrder} onResetPinning={resetPinning} />
    );
    const scrollHint = isOverflowing && (
        <div className="flex items-center gap-2 lg:hidden">
            <div className="flex items-center justify-center bg-primary/10 text-primary rounded p-1 animate-pulse">
                <SwipeIcon size={12} />
            </div>
            <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
                Geser horizontal
            </span>
        </div>
    );

    return (
        <div className="flex flex-col gap-3 w-full">
            {renderToolbar ? (
                <>
                    {renderToolbar(columnSettings)}
                    {scrollHint}
                </>
            ) : (
                <div className="flex items-center justify-between px-1">
                    <div className="flex items-center gap-2">{scrollHint}</div>
                    {columnSettings}
                </div>
            )}

            {/* MAIN TABLE CONTAINER */}
            <div className="relative overflow-hidden rounded border border-border bg-card shadow-sm">
                {/* Floating Selection toolbar */}
                {renderSelectedActions && effectiveSelectedCount > 0 && (
                    <div className="absolute left-14 top-16 z-50 animate-in fade-in slide-in-from-left-4 duration-300 pointer-events-none">
                        <div className="flex items-center gap-2 bg-card/95 backdrop-blur-sm border shadow-2xl rounded-2xl p-2 px-4 pointer-events-auto ring-1 ring-foreground/5">
                            <div className="flex items-center gap-3 pr-3 border-r">
                                <div className="size-6 bg-primary/10 text-primary rounded-lg flex items-center justify-center font-black text-xs">
                                    {effectiveSelectedCount}
                                </div>
                                <span className="text-xs font-bold text-muted-foreground uppercase tracking-widest whitespace-nowrap">
                                    Terpilih
                                </span>
                            </div>
                            <div className="flex items-center gap-1">
                                {renderSelectedActions(
                                    table.getSelectedRowModel().rows.map((r) => r.original)
                                )}
                            </div>
                        </div>
                    </div>
                )}

                <div
                    ref={containerRef}
                    // Short or landscape viewports: cap the box below the visible height so the footer and pagination stay reachable.
                    className="overflow-auto max-h-[min(600px,calc(100dvh-14rem))] min-h-56 scrollbar-thin scrollbar-thumb-border"
                >
                    <DataTableGrid table={table} columnOrder={columnOrder} enableReorder={enableReorder}
                        setColumnOrder={updateColumnOrder} renderSubComponent={renderSubComponent}
                        showFooter={showFooter} stickyFirstColumn={stickyFirstColumn} virtualRows={virtualRows}
                        renderFullWidthRow={renderFullWidthRow} showPinControls={showPinControls} popInColumnIds={popInColumnIds} />
                </div>
            </div>

            {showPagination && (
                <DataTablePagination
                    page={page}
                    take={pageSize}
                    total={total}
                    pageLength={pageLength}
                    onPageChange={onPageChange}
                    onPageSizeChange={onPageSizeChange}
                />
            )}
        </div>
    );
}
