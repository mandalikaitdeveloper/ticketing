import {
    columnOrderingFeature,
    columnPinningFeature,
    columnVisibilityFeature,
    createExpandedRowModel,
    rowExpandingFeature,
    rowPaginationFeature,
    rowSelectionFeature,
    rowSortingFeature,
    tableFeatures,
    type CellData,
    type ColumnDef,
    type RowData,
} from "@tanstack/react-table";

/**
 * The TanStack Table features of the shared DataTable (ADR 0010). A v9 API of a feature that is not
 * registered here does not exist on the table: a screen that needs another feature adds it here.
 */
export const dataTableFeatures = tableFeatures({
    columnVisibilityFeature,
    columnOrderingFeature,
    columnPinningFeature,
    rowPaginationFeature,
    rowSortingFeature,
    rowSelectionFeature,
    rowExpandingFeature,
    expandedRowModel: createExpandedRowModel(),
});

export type DataTableFeatures = typeof dataTableFeatures;

/** The column type of every DataTable. Feature folders use it and never name a TanStack generic. */
export type DataTableColumnDef<TData extends RowData, TValue extends CellData = unknown> = ColumnDef<DataTableFeatures, TData, TValue>;
