# 0010 TanStack Table 9 for the shared DataTable

Status: Accepted (2026-11-19) · Plan: [2026-11-19-react-table-v9](../plans/2026-11-19-react-table-v9.md)

## Context

The list screens use one shared `DataTable` (`apps/web/src/components/ui/table/data.tsx`) on
`@tanstack/react-table` 8.21.3. Version 9 changes how a table is built (migration skill
`migrate-v8-to-v9`, shipped in `@tanstack/table-core` 9.3.1):

- `useReactTable` becomes `useTable`, and each feature is registered in `tableFeatures({...})`.
- The `get*RowModel()` options become feature slots, and `getCoreRowModel()` is automatic.
- `table.getState()` is removed.
- `ColumnDef<TData>` becomes `ColumnDef<TFeatures, TData, TValue>`, and `ColumnMeta` gets `TFeatures`.
- Column pinning names logical sides: `start`/`end`, not `left`/`right`.

`useTable` calls `table_setOptions(..., { syncExternalState: false })` during render and publishes
the controlled state in a layout effect (`@tanstack/react-table` 9.3.1 `dist/useTable.js`). Today
`data.tsx:273-274` calls `table.setOptions` a second time during render to replace the pins with
normalized pins.

The app stores pins in `localStorage` as `{ left, right }` and lays out the sticky columns itself
(`column-pinning.ts`, `use-column-pinning.ts`, `data-table-grid.tsx`). No DRP environment is
deployed (plan Q1).

```mermaid
flowchart LR
    COLS["feature columns.tsx<br/>DataTableColumnDef&lt;TData&gt;[]"] --> DT["DataTable (data.tsx)"]
    LS["localStorage<br/>&lt;tableId&gt;-pinning { start, end }"] --> PIN["useColumnPinning"]
    PIN --> NORM["normalizePinning(pins, leafColumnIds(columns, columnOrder))"]
    DT --> NORM
    NORM -->|"state.columnPinning"| UT["useTable({ features: dataTableFeatures, ... })"]
    DT -->|"pagination, sorting, visibility, order, selection, expanded"| UT
    UT --> GRID["DataTableGrid<br/>data-pin-side start | end"]
```

## Decision

1. Use `@tanstack/react-table` 9.3.1 (exact), the newest release older than 14 days.
2. Define one feature set as a module constant, `dataTableFeatures`, in
   `components/ui/table/table-features.ts`. It holds `columnVisibilityFeature`,
   `columnOrderingFeature`, `columnPinningFeature`, `rowPaginationFeature`, `rowSortingFeature`,
   `rowSelectionFeature`, `rowExpandingFeature`, and the slot `expandedRowModel:
   createExpandedRowModel()`. These are the features `DataTable` uses today. Sizing, filtering, and
   grouping are not used, so they are not registered. No `stockFeatures` and no `useLegacyTable`.
3. Export the type `DataTableFeatures = typeof dataTableFeatures` and the column type
   `DataTableColumnDef<TData extends RowData, TValue = unknown>` from the same file. The feature
   column files and `export.ts` use only `DataTableColumnDef`; a feature folder never names a v9
   generic. The shared table files under `components/ui/table/` use the v9 types with
   `DataTableFeatures` (`Table<DataTableFeatures, TData>`, `Header`, `Cell`, `Row`, `Column`). The
   `ColumnMeta` augmentation in `data-table-grid.tsx` takes `TFeatures` as its first generic, and
   `getCellClassName` receives `Cell<TFeatures, TData, TValue>`. Every generic `TData` of the shared
   table extends `RowData` (`Record<string, any> | Array<any>`, `table-core` 9.3.1
   `dist/types/type-utils.d.ts:4`).
4. `data.tsx` builds the table with `useTable` and the same controlled slices and callbacks as
   today: pagination, sorting, visibility, order, pins, selection, and expanded rows.
   `onPaginationChange` reads the controlled `{ pageIndex: page - 1, pageSize }`, not
   `getState()`. `getRowCanExpand` is true only with `renderSubComponent`, as today.
5. Remove the second `setOptions` call. `leafColumnIds(columns, columnOrder)` computes the leaf
   column ids from the column definitions before `useTable`. It uses the v9 id rule: `id`, else
   `accessorKey` with `.` replaced by `_`, else a string `header` (`table-core` 9.3.1
   `dist/core/columns/constructColumn.js:26`). It orders the ids as `getAllLeafColumns()` does: the
   ids of `columnOrder` first, then the other leaves in definition order (v8 `core/table.js:191`
   `_getOrderColumnsFn`, v9 `coreColumnsFeature.utils.js:138` `orderLeafColumns`).
   `normalizePinning` runs with these ids. A test compares them with `table.getAllLeafColumns()`
   for the test column sets, with an empty and with a changed `columnOrder`.
6. Pins use the logical sides everywhere in the app (plan Q1): `PinPreference = { start, end }` in
   storage and state, `column.pin("start" | "end")`, `table.getStartHeaderGroups()`,
   `getCenterHeaderGroups()`, and `getEndHeaderGroups()`,
   `data-pin-side="start" | "end"`, and the Tailwind classes `inset-s-[…]` and `inset-e-[…]`.
   The storage keys stay `<tableId>-pinning` and `<tableId>-pinning-default`. A stored
   `{ left, right }` value fails `isPinPreference`, so the table starts without saved pins. The
   UI labels "Pin kiri" and "Pin kanan" stay: DRP is left-to-right only.
7. Keep the default `useTable` subscription to every state slice. It re-renders `DataTable` as
   v8 did. Narrower subscriptions (`table.Subscribe`, selectors) are not part of this change.
8. Before the bump, characterization tests on v8 cover the select-all checkbox, sub-rows, the
   footer, and `getCellClassName` (plan Q2). They must pass unchanged on v9, apart from type edits.

## Consequences

- Pins saved by a development browser before this change are ignored once. Visibility and order
  stay (plan BR2).
- A later screen that needs filtering, sizing, or grouping adds its feature to
  `dataTableFeatures`. A v9 API of a feature that is not registered is missing at type level.
- `DataTableColumnDef<TData>` is the one column type for the feature folders. A feature file
  never imports a v9 generic.
- `leafColumnIds` repeats one rule of the library. A v9 change to that rule fails its test.

## Revisit when

- A screen needs another table feature or a second feature set.
- TanStack Table changes the column id rule, the pinning names, or the `useTable` options flow.
