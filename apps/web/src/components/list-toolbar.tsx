import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn, formatNumber } from "@/lib/utils";

type Props = {
    /** The list title, for example "Daftar Gudang". It names the toolbar group too. */
    title: string;
    /** Total of the loaded page, absent while nothing is loaded. */
    total: number | undefined;
    busy: boolean;
    onReload: () => void;
};

/** Toolbar above a list result: title and total on the left, Muat Ulang on the right (DS-B02). */
export function ListToolbar({ title, total, busy, onReload }: Props) {
    return (
        <div role="group" aria-label={`Bilah alat ${title}`} className="flex items-center justify-between gap-4">
            <h2 className="text-sm font-semibold text-foreground">
                {title}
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
