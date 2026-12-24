import { useRef, useState } from "react";
import type { Column, RowData } from "@tanstack/react-table";
import { ArrowLeftToLine, ArrowRightToLine, Pin, PinOff, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import type { DataTableFeatures } from "./table-features";

const choices = [
    { side: "start", label: "Pin kiri", icon: ArrowLeftToLine },
    { side: "end", label: "Pin kanan", icon: ArrowRightToLine },
    { side: false, label: "Lepas pin", icon: PinOff },
] as const;

export function ColumnPinControl<TData extends RowData>({ column }: { column: Column<DataTableFeatures, TData, unknown> }) {
    const [open, setOpen] = useState(false);
    const triggerRef = useRef<HTMLButtonElement>(null);
    const gridRef = useRef<HTMLTableElement | null>(null);
    // Same order as the column settings: the label of the column, then a plain header, then the id (an English code) as the last resort.
    const label = column.columnDef.meta?.label ?? (typeof column.columnDef.header === "string" ? column.columnDef.header : column.id);
    const pinned = column.getIsPinned();

    return (
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
                <Button type="button" variant="ghost" size="icon"
                    ref={triggerRef} data-column-pin-trigger={column.id}
                    aria-label={`Atur pin ${label}`}
                    title={pinned ? `Pin ${pinned === "start" ? "kiri" : "kanan"}` : "Atur pin kolom"}
                    className={cn("size-5 shrink-0 rounded text-muted-foreground/50 hover:bg-primary/10 hover:text-primary", pinned && "bg-primary/10 text-primary")}
                    onPointerDown={(event) => event.stopPropagation()}
                    onClick={(event) => {
                        gridRef.current = event.currentTarget.closest("table");
                        event.stopPropagation();
                    }}>
                    <Pin aria-hidden="true" className={cn("size-3", pinned === "end" && "-rotate-90")} />
                </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-40 p-1" aria-label={`Pin kolom ${label}`}
                onCloseAutoFocus={(event) => {
                    if (triggerRef.current?.isConnected) return;
                    // Pin/unpin replaces the draggable header and its original trigger.
                    event.preventDefault();
                    const triggers = gridRef.current?.tHead?.querySelectorAll<HTMLButtonElement>("[data-column-pin-trigger]");
                    Array.from(triggers ?? []).find((trigger) => trigger.dataset.columnPinTrigger === column.id)?.focus();
                }}
                onPointerDown={(event) => event.stopPropagation()} onClick={(event) => event.stopPropagation()}>
                {choices.map(({ side, label: action, icon: Icon }) => (
                    <Button key={action} type="button" variant="ghost" size="sm"
                        aria-label={`${action} ${label}`} aria-pressed={pinned === side}
                        className="h-8 w-full justify-start gap-2 px-2 text-xs font-medium"
                        onClick={() => { column.pin(side); setOpen(false); }}>
                        <Icon aria-hidden="true" className="size-3.5" />
                        {action}
                        {pinned === side && <Check aria-hidden="true" className="ml-auto size-3 text-primary" />}
                    </Button>
                ))}
            </PopoverContent>
        </Popover>
    );
}
