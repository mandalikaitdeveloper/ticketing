import { useSortable } from "@dnd-kit/sortable";
import { format, parseISO } from "date-fns";
import { id as localeId } from "date-fns/locale";
import { ArrowRight, CalendarDays, Ellipsis, Pencil, Trash2 } from "lucide-react";
import type { KeyboardEventHandler } from "react";
import type { ResponseTicketBoardCardDTO } from "@ticketing/shared/ticket/board/board.schema";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
    DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

export const formatCardDate = (date: string) => format(parseISO(date), "dd MMM yyyy", { locale: localeId });

export const cardButtonId = (id: string) => `board-card-${id}`;
export const cardMenuId = (id: string) => `board-card-menu-${id}`;

/** `open` comes from the card title, `edit` from the card menu; both open the card dialog. */
export type CardAction = "open" | "edit" | "move" | "delete";

const initials = (name: string) => name.split(" ").slice(0, 2).map((word) => word[0]).join("").toUpperCase();

interface CardFactsProps { card: ResponseTicketBoardCardDTO }

export function CardFacts({ card }: CardFactsProps) {
    return (
        <>
            {card.target_date && (
                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1.5 tabular-nums">
                        <CalendarDays aria-hidden="true" className="size-3.5" />{formatCardDate(card.target_date)}
                    </span>
                    {card.is_late && <Badge variant="outline" className="border-destructive/25 bg-destructive/10 text-destructive-text">Lewat target</Badge>}
                </div>
            )}
            {card.assignee && (
                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <span aria-hidden="true" className="grid size-5 shrink-0 place-items-center rounded-full bg-secondary text-[9px] font-bold text-secondary-foreground">
                        {initials(card.assignee.name)}
                    </span>
                    <span className="min-w-0 break-words">{card.assignee.name}</span>
                    {!card.assignee.is_member && <Badge variant="outline" className="border-warning/25 bg-warning/10 text-warning">Bukan anggota tiket lagi</Badge>}
                </div>
            )}
        </>
    );
}

interface BoardCardProps {
    card: ResponseTicketBoardCardDTO;
    editable: boolean;
    draggingColumn: boolean;
    onAction: (action: CardAction, card: ResponseTicketBoardCardDTO) => void;
}

export function BoardCard({ card, editable, draggingColumn, onAction }: BoardCardProps) {
    const { attributes, listeners, setNodeRef, setActivatorNodeRef, isDragging } = useSortable({
        id: card.id,
        data: { type: "card" },
        // A dragged column lands on columns only.
        disabled: { draggable: !editable, droppable: draggingColumn },
    });
    // The pointer drags the whole card. The keyboard drags from the title button only, so the menu keeps its own keys.
    const { onKeyDown, ...pointerListeners } = (editable && listeners) || {};

    return (
        <li ref={setNodeRef} className="relative">
            <div {...pointerListeners}
                className={cn("relative rounded-md border bg-card p-3 text-card-foreground",
                    editable && "cursor-grab select-none [-webkit-touch-callout:none]", isDragging && "border-dashed opacity-40")}>
                {/* The overlay of the title button makes the whole card open the dialog. */}
                <Button ref={setActivatorNodeRef} id={cardButtonId(card.id)} type="button" variant="link"
                    onClick={() => onAction("open", card)} onKeyDown={onKeyDown as KeyboardEventHandler | undefined}
                    // Space drags the card; without this some browsers also click it on the key release.
                    onKeyUp={(event) => { if (editable && event.code === "Space") event.preventDefault(); }}
                    aria-describedby={editable ? attributes["aria-describedby"] : undefined}
                    aria-roledescription={editable ? "kartu yang bisa digeser" : undefined}
                    className={cn("h-auto w-full shrink justify-start whitespace-normal wrap-anywhere p-0 text-left text-sm font-medium leading-snug text-foreground after:absolute after:inset-0 hover:no-underline active:scale-100",
                        editable && "pr-7 max-lg:pr-10")}>
                    {card.title}
                </Button>
                <CardFacts card={card} />
            </div>
            {editable && (
                <DropdownMenu>
                    <Tooltip>
                        <TooltipTrigger asChild>
                            <DropdownMenuTrigger asChild>
                                <Button id={cardMenuId(card.id)} type="button" variant="ghost" size="icon" aria-label={`Menu kartu ${card.title}`}
                                    className="absolute right-1.5 top-1.5 text-muted-foreground max-lg:right-0.5 max-lg:top-0.5 max-lg:size-11">
                                    <Ellipsis aria-hidden="true" />
                                </Button>
                            </DropdownMenuTrigger>
                        </TooltipTrigger>
                        <TooltipContent>Menu kartu {card.title}</TooltipContent>
                    </Tooltip>
                    <DropdownMenuContent align="end" className="w-52">
                        <DropdownMenuItem className="max-lg:min-h-11" onSelect={() => onAction("edit", card)}>
                            <Pencil aria-hidden="true" />Ubah
                        </DropdownMenuItem>
                        <DropdownMenuItem className="max-lg:min-h-11" onSelect={() => onAction("move", card)}>
                            <ArrowRight aria-hidden="true" />Pindahkan ke…
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem variant="destructive" className="max-lg:min-h-11" onSelect={() => onAction("delete", card)}>
                            <Trash2 aria-hidden="true" />Hapus
                        </DropdownMenuItem>
                    </DropdownMenuContent>
                </DropdownMenu>
            )}
        </li>
    );
}
