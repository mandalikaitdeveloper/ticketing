import {
    closestCenter, closestCorners, DndContext, DragOverlay, KeyboardSensor, MouseSensor, pointerWithin, TouchSensor,
    useSensor, useSensors, type Active, type CollisionDetection, type DragEndEvent, type Over,
} from "@dnd-kit/core";
import { SortableContext, sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import { useState, type ReactNode } from "react";
import type { ResponseTicketBoardCardDTO, ResponseTicketBoardColumnDTO } from "@ticketing/shared/ticket/board/board.schema";
import { cardAnnouncement, columnAnnouncement, DRAG_INSTRUCTIONS } from "../board.announcements";
import { columnDropPosition, columnOfCard, dropTarget, type CardPlace } from "../board.move";
import { cardButtonId, CardFacts, type CardAction } from "./board-card";
import { BoardColumn, stillStrategy, type ColumnAction } from "./board-column";

const isColumn = (item: Active) => item.data.current?.type === "column";

// The keyboard sensor has no pointer, so it falls back to the closest corners.
const collisions: CollisionDetection = (args) => {
    if (args.active.data.current?.type === "column") {
        return closestCenter({ ...args, droppableContainers: args.droppableContainers.filter((item) => item.data.current?.type === "column") });
    }
    const hits = pointerWithin(args);
    const cards = hits.filter((hit) => hit.data?.droppableContainer.data.current?.type === "card");
    if (cards.length > 0) return cards;
    return hits.length > 0 ? hits : closestCorners(args);
};

function placeOf(columns: ResponseTicketBoardColumnDTO[], active: Active, over: Over | null): CardPlace | undefined {
    if (!over) return undefined;
    const dragged = active.rect.current.translated;
    const below = dragged !== null && dragged.top > over.rect.top + over.rect.height / 2;
    return dropTarget(columns, String(active.id), String(over.id), below) ?? undefined;
}

export function BoardColumns({ columns, editable, onColumnAction, onCardAction, onMoveCard, onMoveColumn, footer }: {
    columns: ResponseTicketBoardColumnDTO[];
    editable: boolean;
    onColumnAction: (action: ColumnAction, column: ResponseTicketBoardColumnDTO) => void;
    onCardAction: (action: CardAction, card: ResponseTicketBoardCardDTO) => void;
    onMoveCard: (cardId: string, place: CardPlace) => void;
    onMoveColumn: (columnId: string, position: number) => void;
    footer: (columnId: string) => ReactNode;
}) {
    const [drag, setDrag] = useState<{ id: string; column: boolean; overId?: string; place?: CardPlace }>();
    const sensors = useSensors(
        useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
        // The press delay keeps the horizontal scroll of the board on touch screens.
        useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 8 } }),
        useSensor(KeyboardSensor, {
            coordinateGetter: sortableKeyboardCoordinates,
            // Enter on a card title opens the card; Space picks it up.
            keyboardCodes: { start: ["Space"], cancel: ["Escape"], end: ["Space", "Enter"] },
        }),
    );

    const announce = (kind: "lift" | "over" | "drop" | "cancel", active: Active, over: Over | null) =>
        isColumn(active)
            ? columnAnnouncement(kind, columns, String(active.id), over ? columnDropPosition(columns, String(over.id)) : undefined)
            : cardAnnouncement(kind, columns, String(active.id), placeOf(columns, active, over));

    function end({ active, over }: DragEndEvent) {
        setDrag(undefined);
        const id = String(active.id);
        if (isColumn(active)) {
            const position = over ? columnDropPosition(columns, String(over.id)) : -1;
            if (position >= 0 && position !== columns.findIndex((column) => column.id === id)) onMoveColumn(id, position);
            return;
        }
        const place = placeOf(columns, active, over);
        const source = columnOfCard(columns, id);
        if (!place || !source) return;
        if (place.columnId === source.id && source.cards[place.position]?.id === id) return;
        onMoveCard(id, place);
        // A card in another column is a new element, so the focus goes there after the render.
        if (place.columnId !== source.id) setTimeout(() => document.getElementById(cardButtonId(id))?.focus(), 0);
    }

    // The drop line counts the dragged card, which stays in its list as a ghost.
    function dropIndex(column: ResponseTicketBoardColumnDTO) {
        if (!drag?.place || drag.place.columnId !== column.id) return undefined;
        const from = column.cards.findIndex((card) => card.id === drag.id);
        if (from === -1) return drag.place.position;
        if (from === drag.place.position) return undefined;
        return drag.place.position + (drag.place.position > from ? 1 : 0);
    }

    const draggedColumn = drag?.column ? columns.find((column) => column.id === drag.id) : undefined;
    const draggedCard = drag && !drag.column ? columnOfCard(columns, drag.id)?.cards.find((card) => card.id === drag.id) : undefined;
    const targetColumn = drag?.column
        ? columns[drag.overId ? columnDropPosition(columns, drag.overId) : -1]?.id
        : drag?.place?.columnId;

    return (
        <DndContext sensors={sensors} collisionDetection={collisions}
            accessibility={{
                screenReaderInstructions: { draggable: DRAG_INSTRUCTIONS },
                announcements: {
                    onDragStart: ({ active }) => announce("lift", active, null),
                    onDragOver: ({ active, over }) => announce("over", active, over),
                    onDragEnd: ({ active, over }) => announce("drop", active, over),
                    onDragCancel: ({ active }) => announce("cancel", active, null),
                },
            }}
            onDragStart={({ active }) => setDrag({ id: String(active.id), column: isColumn(active) })}
            onDragOver={({ active, over }) => setDrag({
                id: String(active.id), column: isColumn(active), overId: over ? String(over.id) : undefined,
                place: isColumn(active) ? undefined : placeOf(columns, active, over),
            })}
            onDragCancel={() => setDrag(undefined)}
            onDragEnd={end}>
            <div className="flex min-w-0 snap-x gap-3 overflow-x-auto pb-3">
                <SortableContext items={columns.map((column) => column.id)} strategy={stillStrategy}>
                    {columns.map((column) => (
                        <BoardColumn key={column.id} column={column} count={columns.length} editable={editable}
                            draggingColumn={drag?.column ?? false} highlighted={targetColumn === column.id && drag?.id !== column.id}
                            dropIndex={dropIndex(column)} onColumnAction={onColumnAction} onCardAction={onCardAction}
                            footer={editable ? footer(column.id) : null} />
                    ))}
                </SortableContext>
            </div>
            <DragOverlay>
                {draggedCard && (
                    <div className="rotate-2 cursor-grabbing rounded-md border border-primary bg-card p-3 text-card-foreground shadow-elevated">
                        <p className="wrap-anywhere text-sm font-medium leading-snug">{draggedCard.title}</p>
                        <CardFacts card={draggedCard} />
                    </div>
                )}
                {draggedColumn && (
                    <div className="cursor-grabbing rounded-md border border-primary bg-muted px-3 py-3 text-sm font-semibold shadow-elevated">
                        {draggedColumn.name} <span className="font-normal text-muted-foreground">({draggedColumn.cards.length})</span>
                    </div>
                )}
            </DragOverlay>
        </DndContext>
    );
}
