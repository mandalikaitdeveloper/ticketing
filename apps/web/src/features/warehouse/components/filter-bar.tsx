import { RotateCcw, Search } from "lucide-react";
import type { QueryWarehouseListDTO } from "@ticketing/shared/warehouse/warehouse.schema";
import { Button } from "@/components/ui/button";
import { SelectFilter } from "@/components/ui/form/select";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import {
    WAREHOUSE_SORT_OPTIONS,
    WAREHOUSE_TYPE_FILTER_OPTIONS,
    sortOptionValue,
} from "../warehouse.utils";
import type { useWarehouseTableState } from "../use.warehouse";

type Table = ReturnType<typeof useWarehouseTableState>;

type Props = {
    table: Pick<Table, "searchInput" | "setSearch" | "hasCriteria" | "setType" | "setSort" | "resetAll">;
    params: QueryWarehouseListDTO;
};

/**
 * Filter row of Gudang: search, type segmented control, sort, and Atur Ulang (DS-G01).
 * Every change applies at once; the search debounces in the table state.
 */
export function WarehouseFilterBar({ table, params }: Props) {
    return (
        <div className="flex flex-col gap-3 rounded-md border border-border bg-muted/50 p-4 md:flex-row md:flex-wrap md:items-center">
            <InputGroup className="w-full bg-card md:w-72">
                <InputGroupAddon>
                    <Search aria-hidden="true" className="size-4 text-muted-foreground" />
                </InputGroupAddon>
                <InputGroupInput
                    placeholder="Cari nama gudang"
                    aria-label="Cari nama gudang"
                    maxLength={100}
                    value={table.searchInput}
                    className="h-9 bg-card text-xs font-medium"
                    onChange={(event) => table.setSearch(event.target.value)}
                />
            </InputGroup>
            <div
                role="group"
                aria-label="Tipe Gudang"
                className="flex w-full items-center gap-0.5 rounded-md border border-border bg-card p-0.5 md:w-auto md:shrink-0"
            >
                {WAREHOUSE_TYPE_FILTER_OPTIONS.map((option) => {
                    const active = params.type === option.value;
                    return (
                        <Button
                            key={option.label}
                            variant={active ? "default" : "ghost"}
                            size="sm"
                            aria-pressed={active}
                            className="min-w-0 flex-1 px-2.5 text-xs md:flex-none md:px-3"
                            onClick={() => table.setType(option.value)}
                        >
                            {option.label}
                        </Button>
                    );
                })}
            </div>
            <SelectFilter
                className="w-full min-w-0 md:w-52"
                aria-label="Urutkan"
                placeholder="Urutkan"
                variant="outline"
                value={sortOptionValue(params.sortBy, params.sortOrder)}
                options={WAREHOUSE_SORT_OPTIONS.map(({ value, label }) => ({ value, label }))}
                onChange={(value) => table.setSort(String(value))}
            />
            {table.hasCriteria && (
                <Button variant="ghost" size="sm" className="h-9 shrink-0 self-start text-xs md:self-auto" onClick={table.resetAll}>
                    <RotateCcw aria-hidden="true" className="size-3" /> Atur Ulang
                </Button>
            )}
        </div>
    );
}
