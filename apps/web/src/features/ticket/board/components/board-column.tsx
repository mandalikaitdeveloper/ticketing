import { SortableContext, useSortable, type SortingStrategy } from "@dnd-kit/sortable";
import { ArrowLeft, ArrowRight, CheckCircle2, Ellipsis, GripVertical, Pencil, Trash2 } from "lucide-react";
import type { ReactNode } from "react";
import type { ResponseTicketBoardCardDTO, ResponseTicketBoardColumnDTO } from "@ticketing/shared/ticket/board/board.schema";
import { Button } from "@/components/ui/button";
import {
    DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { BoardCard, type CardAction } from "./board-card";

export const columnMenuId = (id: string) => `board-column-menu-${id}`;

export type ColumnAction = "rename" | "mark-done" | "left" | "right" | "delete";

// A drag shows a drop line, so the other items do not shift.
export const stillStrategy: SortingStrategy = () => null;

const DropLine = () => (
    // No height and no extra gap: a line that shifted the cards would move them away from their measured places.
    <li aria-hidden="true" data-testid="drop-line" className="relative -mt-2 h-0">
        <span className="absolute inset-x-0 top-0 flex items-center">
            <span className="size-2 rounded-full border-2 border-primary bg-card" /><span className="h-0.5 flex-1 bg-primary" />
        </span>
    </li>
);

interface BoardColumnProps {
    column: ResponseTicketBoardColumnDTO;
    /** The number of columns of the board. */
    count: number;
    editable: boolean;
    draggingColumn: boolean;
    highlighted: boolean;
    /** The list index before which the drop line shows. */
    dropIndex: number | undefined;
    onColumnAction: (action: ColumnAction, column: ResponseTicketBoardColumnDTO) => void;
    onCardAction: (action: CardAction, card: ResponseTicketBoardCardDTO) => void;
    footer: ReactNode;
}

export function BoardColumn({
    column, count, editable, draggingColumn, highlighted, dropIndex, onColumnAction, onCardAction, footer,
}: BoardColumnProps) {
    const { attributes, listeners, setNodeRef, setActivatorNodeRef, isDragging } = useSortable({
        id: column.id,
        data: { type: "column" },
        disabled: { draggable: !editable },
    });
    const headingId = `board-column-name-${column.id}`;
    const items = column.cards.map((card) => (
        <BoardCard key={card.id} card={card} editable={editable} draggingColumn={draggingColumn} onAction={onCardAction} />
    ));
    if (dropIndex !== undefined) items.splice(dropIndex, 0, <DropLine key="drop-line" />);

    return (
        <section ref={setNodeRef} aria-labelledby={headingId}
            className={cn("flex w-[85vw] shrink-0 snap-start flex-col self-start rounded-md border bg-muted md:w-72",
                highlighted && "border-primary ring-1 ring-inset ring-primary", isDragging && "border-dashed opacity-40")}>
            <header className="flex min-h-12 items-center gap-1 px-2">
                {editable && (
                    <Tooltip>
                        <TooltipTrigger asChild>
                            <Button ref={setActivatorNodeRef} {...attributes} {...listeners} type="button" variant="ghost" size="icon"
                                aria-label={`Geser kolom ${column.name}`} aria-roledescription="kolom yang bisa digeser" aria-pressed={undefined}
                                className="cursor-grab touch-none text-muted-foreground max-lg:size-11">
                                <GripVertical aria-hidden="true" />
                            </Button>
                        </TooltipTrigger>
                        <TooltipContent>Geser kolom {column.name}</TooltipContent>
                    </Tooltip>
                )}
                <h3 id={headingId} className={cn("min-w-0 wrap-anywhere text-sm font-semibold", !editable && "pl-2")}>{column.name}</h3>
                <span className="text-xs tabular-nums text-muted-foreground">({column.cards.length})</span>
                {column.is_done && (
                    <Tooltip>
                        <TooltipTrigger asChild>
                            <span tabIndex={0} role="img" aria-label="Kolom selesai"
                                className="grid size-6 shrink-0 place-items-center rounded-sm text-success outline-none focus-visible:ring-2 focus-visible:ring-ring max-lg:size-11">
                                <CheckCircle2 aria-hidden="true" className="size-4" />
                            </span>
                        </TooltipTrigger>
                        <TooltipContent>Kolom selesai</TooltipContent>
                    </Tooltip>
                )}
                {editable && (
                    <DropdownMenu>
                        <Tooltip>
                            <TooltipTrigger asChild>
                                <DropdownMenuTrigger asChild>
                                    <Button id={columnMenuId(column.id)} type="button" variant="ghost" size="icon"
                                        aria-label={`Menu kolom ${column.name}`} className="ml-auto text-muted-foreground max-lg:size-11">
                                        <Ellipsis aria-hidden="true" />
                                    </Button>
                                </DropdownMenuTrigger>
                            </TooltipTrigger>
                            <TooltipContent>Menu kolom {column.name}</TooltipContent>
                        </Tooltip>
                        <DropdownMenuContent align="end" className="w-56">
                            <DropdownMenuItem className="max-lg:min-h-11" onSelect={() => onColumnAction("rename", column)}>
                                <Pencil aria-hidden="true" />Ubah nama
                            </DropdownMenuItem>
                            {!column.is_done && (
                                <DropdownMenuItem className="max-lg:min-h-11" onSelect={() => onColumnAction("mark-done", column)}>
                                    <CheckCircle2 aria-hidden="true" />Jadikan kolom selesai
                                </DropdownMenuItem>
                            )}
                            <DropdownMenuItem className="max-lg:min-h-11" disabled={column.position === 0} onSelect={() => onColumnAction("left", column)}>
                                <ArrowLeft aria-hidden="true" />Geser ke kiri
                            </DropdownMenuItem>
                            <DropdownMenuItem className="max-lg:min-h-11" disabled={column.position === count - 1} onSelect={() => onColumnAction("right", column)}>
                                <ArrowRight aria-hidden="true" />Geser ke kanan
                            </DropdownMenuItem>
                            {!column.is_done && (
                                <>
                                    <DropdownMenuSeparator />
                                    <DropdownMenuItem variant="destructive" className="max-lg:min-h-11" onSelect={() => onColumnAction("delete", column)}>
                                        <Trash2 aria-hidden="true" />Hapus kolom
                                    </DropdownMenuItem>
                                </>
                            )}
                        </DropdownMenuContent>
                    </DropdownMenu>
                )}
            </header>
            <div className="flex flex-col gap-2 px-2 pb-2">
                <SortableContext items={column.cards.map((card) => card.id)} strategy={stillStrategy}>
                    {items.length > 0 && <ul className="flex flex-col gap-2">{items}</ul>}
                </SortableContext>
                {column.cards.length === 0 && <p className="px-1 py-3 text-sm text-muted-foreground">Belum ada kartu.</p>}
                {footer}
            </div>
        </section>
    );
}
