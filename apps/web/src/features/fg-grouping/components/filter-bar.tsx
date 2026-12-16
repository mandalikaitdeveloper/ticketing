import { RotateCcw, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import type { useFgGroupingTableState } from "../use.fg-grouping";

type Table = ReturnType<typeof useFgGroupingTableState>;

type Props = {
    table: Pick<Table, "searchInput" | "setSearch" | "hasCriteria" | "resetAll">;
};

const SEARCH_LABEL = "Cari grup, kode, atau nama produk";

/**
 * Filter row of FG Grouping: one search and Atur Ulang (DS-G01). The search applies after a short
 * debounce in the table state. Atur Ulang shows only while a search is active.
 */
export function FgGroupingFilterBar({ table }: Props) {
    return (
        <div className="flex flex-col gap-3 rounded-md border border-border bg-muted/50 p-4 md:flex-row md:flex-wrap md:items-center">
            <InputGroup className="w-full bg-card md:w-80">
                <InputGroupAddon>
                    <Search aria-hidden="true" className="size-4 text-muted-foreground" />
                </InputGroupAddon>
                <InputGroupInput
                    placeholder={SEARCH_LABEL}
                    aria-label={SEARCH_LABEL}
                    maxLength={100}
                    value={table.searchInput}
                    className="h-9 text-xs font-medium"
                    onChange={(event) => table.setSearch(event.target.value)}
                />
            </InputGroup>
            {table.hasCriteria && (
                <Button variant="ghost" size="sm" className="h-9 shrink-0 self-start text-xs md:self-auto" onClick={table.resetAll}>
                    <RotateCcw aria-hidden="true" className="size-3" /> Atur Ulang
                </Button>
            )}
        </div>
    );
}
