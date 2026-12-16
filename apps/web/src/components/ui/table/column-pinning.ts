import type { CellData, ColumnPinningState, RowData } from "@tanstack/react-table";
import type { DataTableColumnDef } from "./table-features";

/** Saved and normalized pins, on the logical sides of TanStack Table 9 (ADR 0010). */
export type PinPreference = ColumnPinningState;
export type PinOffset = { side: "start" | "end"; offset: number };

/** Pins saved before TanStack Table 9 (`{ left, right }`) fail this check, so the table starts without them. */
export function isPinPreference(value: unknown): value is PinPreference {
    return typeof value === "object" && value !== null
        && "start" in value && Array.isArray(value.start)
        && value.start.every((id: unknown) => typeof id === "string")
        && "end" in value && Array.isArray(value.end)
        && value.end.every((id: unknown) => typeof id === "string");
}

/**
 * Leaf column ids in the order of `table.getAllLeafColumns()`, computed from the definitions before the
 * table exists: the ids of `columnOrder` first, then the other leaves in definition order. The id rule is
 * TanStack's: `id`, else `accessorKey` with dots as underscores, else a string `header` (ADR 0010).
 */
export function leafColumnIds<TData extends RowData, TValue extends CellData>(columns: readonly DataTableColumnDef<TData, TValue>[], columnOrder: readonly string[]): string[] {
    const leaves = columns.flatMap(function leafIds(column: DataTableColumnDef<TData, TValue>): string[] {
        if ("columns" in column && column.columns?.length) return column.columns.flatMap(leafIds);
        const accessorKey = "accessorKey" in column ? column.accessorKey : undefined;
        const id = column.id
            ?? (accessorKey === undefined ? undefined : String(accessorKey).replaceAll(".", "_"))
            ?? (typeof column.header === "string" ? column.header : undefined);
        return id === undefined ? [] : [id];
    });
    const ordered = columnOrder.filter((id, index) => leaves.includes(id) && columnOrder.indexOf(id) === index);
    return [...ordered, ...leaves.filter((id) => !ordered.includes(id))];
}

export function normalizePinning(pins: Partial<ColumnPinningState>, orderedIds: string[], selection: boolean): PinPreference {
    const startIds = new Set(pins.start ?? []);
    const endIds = new Set(pins.end ?? []);
    const dataIds = [...new Set(orderedIds)].filter((id) => id !== "select");
    return {
        start: [...(selection ? ["select"] : []), ...dataIds.filter((id) => startIds.has(id))],
        end: dataIds.filter((id) => endIds.has(id) && !startIds.has(id)),
    };
}

export function getPinOffsets(pins: PinPreference, visibleIds: string[], widths: ReadonlyMap<string, number>): Map<string, PinOffset> {
    const visible = new Set(visibleIds);
    const result = new Map<string, PinOffset>();
    for (const side of ["start", "end"] as const) {
        const ids = pins[side].filter((id) => visible.has(id));
        let offset = 0;
        for (const id of side === "end" ? [...ids].reverse() : ids) {
            result.set(id, { side, offset });
            offset += widths.get(id) ?? 0;
        }
    }
    return result;
}
