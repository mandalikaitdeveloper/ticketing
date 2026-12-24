import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn, formatNumber } from "@/lib/utils";

export interface DataTablePaginationProps {
    page: number;
    take: number;
    total: number;
    pageLength?: number[];
    onPageChange: (page: number) => void;
    onPageSizeChange: (take: number) => void;
    className?: string;
}

export function DataTablePagination({
    page,
    take,
    total,
    pageLength = [10, 25, 50, 100, 250, 500],
    onPageChange,
    onPageSizeChange,
    className,
}: DataTablePaginationProps) {
    const totalPages = Math.max(1, Math.ceil(total / take));
    const startItem = total === 0 ? 0 : (page - 1) * take + 1;
    const endItem = Math.min(total, page * take);
    const sizes = Array.from(new Set([...pageLength, take])).sort((a, b) => a - b);

    return (
        <div
            className={cn(
                "flex flex-col sm:flex-row items-center justify-between gap-4 py-2 px-1",
                className,
            )}
        >
            <div className="flex items-center gap-2">
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
                    Menampilkan{" "}
                    <span className="text-foreground font-bold">
                        {formatNumber(startItem)}-{formatNumber(endItem)}
                    </span>{" "}
                    dari{" "}
                    <span className="text-foreground font-bold">{formatNumber(total)}</span>
                </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-1.5">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                        Baris
                    </span>
                    <Select
                        value={take.toString()}
                        onValueChange={(v) => onPageSizeChange(Number(v))}
                    >
                        <SelectTrigger
                            aria-label="Jumlah baris per halaman"
                            size="sm"
                            className="h-7 w-auto gap-1 px-2 text-xs font-bold max-lg:min-h-11 max-lg:min-w-11"
                        >
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent align="end" className="min-w-0">
                            {sizes.map((s) => (
                                <SelectItem key={s} value={s.toString()} className="text-xs">
                                    {s}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>

                <div className="flex items-center gap-1.5">
                    <div className="flex h-7 items-center justify-center rounded-md bg-muted/50 px-2.5 text-xs font-bold tabular-nums text-foreground">
                        {page} <span className="mx-1.5 font-normal text-muted-foreground">/</span>{" "}
                        {totalPages}
                    </div>

                    <div className="flex items-center gap-1 max-lg:gap-2">
                        {[
                            { label: "Halaman pertama", icon: ChevronsLeft, target: 1, disabled: page <= 1 },
                            { label: "Halaman sebelumnya", icon: ChevronLeft, target: page - 1, disabled: page <= 1 },
                            { label: "Halaman berikutnya", icon: ChevronRight, target: page + 1, disabled: page >= totalPages },
                            { label: "Halaman terakhir", icon: ChevronsRight, target: totalPages, disabled: page >= totalPages },
                        ].map(({ label, icon: Icon, target, disabled }) => (
                            <Tooltip key={label}>
                                <TooltipTrigger asChild>
                                    <Button
                                        variant="outline"
                                        size="icon"
                                        className="h-7 w-7 rounded-md shadow-none transition-all hover:bg-muted hover:text-primary max-lg:size-11"
                                        aria-label={label}
                                        onClick={() => onPageChange(target)}
                                        disabled={disabled || total === 0}
                                    >
                                        <Icon size={14} aria-hidden="true" />
                                    </Button>
                                </TooltipTrigger>
                                <TooltipContent>{label}</TooltipContent>
                            </Tooltip>
                        ))}
                    </div>
                </div>
            </div>
        </div>
    );
}
