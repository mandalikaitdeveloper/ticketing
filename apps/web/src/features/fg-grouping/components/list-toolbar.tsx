import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn, formatNumber } from "@/lib/utils";

type Props = {
    /** Group total of the loaded page, absent while nothing is loaded. */
    total: number | undefined;
    busy: boolean;
    onReload: () => void;
};

/** Toolbar above the grouped table: title and total on the left, Muat Ulang on the right (DS-B02). */
export function FgGroupingListToolbar({ total, busy, onReload }: Props) {
    return (
        <div role="group" aria-label="Toolbar Daftar Grup" className="flex items-center justify-between gap-4">
            <h2 className="text-sm font-semibold text-foreground">
                Daftar Grup
                <span aria-live="polite" className="ml-2 font-normal tabular-nums text-muted-foreground">
                    {total !== undefined && `(${formatNumber(total)})`}
                </span>
            </h2>
            <Button variant="ghost" size="sm" className="text-xs text-muted-foreground" disabled={busy} onClick={onReload}>
                <RefreshCw aria-hidden="true" className={cn("size-3", busy && "motion-safe:animate-spin")} /> Muat Ulang
            </Button>
        </div>
    );
}
