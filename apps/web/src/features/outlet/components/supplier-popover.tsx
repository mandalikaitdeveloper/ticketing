import type { ResponseOutletSupplierDTO } from "@ticketing/shared/outlet/outlet.schema";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

const EMPTY = "–";

/**
 * Pemasok (FG) cell: the first supplier, and "+N" for the rest. "+N" is a button that opens a
 * popover with every supplier and its priority in the order sent (BR10). No link inside: the
 * detail holds the links (ui.md). A button opens by click, Enter, and Space; Escape closes it.
 */
export function SupplierCell({ suppliers }: { suppliers: readonly ResponseOutletSupplierDTO[] }) {
    if (suppliers.length === 0) return <span className="text-sm text-muted-foreground">{EMPTY}</span>;
    const [first, ...rest] = suppliers;
    return (
        <div className="flex min-w-0 items-center gap-2">
            <span className="truncate text-sm text-foreground">{first.name}</span>
            {rest.length > 0 && (
                <Popover>
                    <PopoverTrigger asChild>
                        <Button
                            type="button"
                            variant="outline"
                            size="xs"
                            className="shrink-0 tabular-nums"
                            aria-label={`+${rest.length} pemasok lainnya`}
                        >
                            +{rest.length}
                        </Button>
                    </PopoverTrigger>
                    <PopoverContent align="start" aria-label="Gudang Pemasok" className="flex flex-col gap-2 p-3">
                        <p className="text-xs font-semibold text-muted-foreground">Gudang Pemasok ({suppliers.length})</p>
                        <ol className="flex flex-col divide-y divide-border">
                            {suppliers.map((supplier) => (
                                <li key={supplier.slug} className="flex items-center justify-between gap-3 py-1.5 text-sm">
                                    <span className="min-w-0 truncate text-foreground">{supplier.name}</span>
                                    <span className="shrink-0 whitespace-nowrap text-xs tabular-nums text-muted-foreground">
                                        Prioritas {supplier.priority}
                                    </span>
                                </li>
                            ))}
                        </ol>
                    </PopoverContent>
                </Popover>
            )}
        </div>
    );
}
