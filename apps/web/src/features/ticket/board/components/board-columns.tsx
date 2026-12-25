import {
    closestCenter, closestCorners, DndContext, DragOverlay, KeyboardSensor, MouseSensor, pointerWithin, TouchSensor,
    useSensor, useSensors, type Active, type CollisionDetection, type DragEndEvent, type KeyboardCoordinateGetter, type Over,
} from "@dnd-kit/core";
import { SortableContext } from "@dnd-kit/sortable";
import { useRef, useState, type ReactNode } from "react";
import type { ResponseTicketBoardCardDTO, ResponseTicketBoardColumnDTO } from "@ticketing/shared/ticket/board/board.schema";
import { cardAnnouncement, columnAnnouncement, DRAG_INSTRUCTIONS } from "../board.announcements";
import {
    columnDropPosition, columnOfCard, dropTarget, keyboardCardStep, keyboardColumnStep, type CardPlace,
} from "../board.move";
import { CardFacts, type CardAction } from "./board-card";
import { BoardColumn, stillStrategy, type ColumnAction } from "./board-column";

const isColumn = (item: Active) => item.data.current?.type === "column";

const pointerCollisions: CollisionDetection = (args) => {
    if (args.active.data.current?.type === "column") {
        return closestCenter({ ...args, droppableContainers: args.droppableContainers.filter((item) => item.data.current?.type === "column") });
    }
    const hits = pointerWithin(args);
    const cards = hits.filter((hit) => hit.data?.droppableContainer.data.current?.type === "card");
    if (cards.length > 0) return cards;
    return hits.length > 0 ? hits : closestCorners(args);
};

function placeOf(
    columns: ResponseTicketBoardColumnDTO[], active: Active, over: Over | null, keyboard: boolean,
): CardPlace | undefined {
    if (!over) return undefined;
    // A keyboard drag has no pointer: its target names the place itself, so no half of a card counts.
    const dragged = keyboard ? null : active.rect.current.translated;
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
    // The target of a keyboard drag comes from the arrows and the columns, never from the nearest rect.
    const keyed = useRef<{ overId?: string }>(undefined);
    const collisions: CollisionDetection = (args) =>
        args.pointerCoordinates ? pointerCollisions(args) : [{ id: keyed.current?.overId ?? args.active.id }];

    /** The top left of the drag overlay on the next target. Every target has its own point, so the sensor sees each step. */
    const arrowKeys: KeyboardCoordinateGetter = (event, { context }) => {
        if (!event.code.startsWith("Arrow")) return undefined;
        // Also an arrow with nowhere to go must not scroll the page during a drag.
        event.preventDefault();
        const { active, droppableRects } = context;
        if (!active) return undefined;
        const id = String(active.id);
        const current = keyed.current?.overId ?? id;
        const next = isColumn(active)
            ? keyboardColumnStep(columns, current, event.code)
            : keyboardCardStep(columns, id, current, event.code);
        const rect = next ? droppableRects.get(next) : undefined;
        if (!next || !rect) return undefined;
        keyed.current = { overId: next };
        const column = isColumn(active) ? undefined : columns.find((item) => item.id === next);
        if (!column) return { x: rect.left, y: rect.top };
        // The end of a column: under its last card, or under its header when it is empty.
        const last = column.cards.filter((card) => card.id !== id).at(-1);
        const lastRect = last ? droppableRects.get(last.id) : undefined;
        return lastRect ? { x: lastRect.left, y: lastRect.bottom + 8 } : { x: rect.left + 9, y: rect.top + 48 };
    };

    const sensors = useSensors(
        useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
        // The press delay keeps the horizontal scroll of the board on touch screens.
        useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 8 } }),
        useSensor(KeyboardSensor, {
            coordinateGetter: arrowKeys,
            // Enter on a card title opens the card; Space picks it up.
            keyboardCodes: { start: ["Space"], cancel: ["Escape"], end: ["Space", "Enter"] },
        }),
    );

    const announce = (kind: "lift" | "over" | "drop" | "cancel", active: Active, over: Over | null) =>
        isColumn(active)
            ? columnAnnouncement(kind, columns, String(active.id), over ? columnDropPosition(columns, String(over.id)) : undefined)
            : cardAnnouncement(kind, columns, String(active.id), placeOf(columns, active, over, keyed.current !== undefined));

    function end({ active, over }: DragEndEvent) {
        setDrag(undefined);
        const keyboard = keyed.current !== undefined;
        const id = String(active.id);
        if (isColumn(active)) {
            const position = over ? columnDropPosition(columns, String(over.id)) : -1;
            if (position >= 0 && position !== columns.findIndex((column) => column.id === id)) onMoveColumn(id, position);
            return;
        }
        const place = placeOf(columns, active, over, keyboard);
        const source = columnOfCard(columns, id);
        if (!place || !source) return;
        if (place.columnId === source.id && source.cards[place.position]?.id === id) return;
        onMoveCard(id, place);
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
            onDragStart={({ active, activatorEvent }) => {
                keyed.current = activatorEvent instanceof KeyboardEvent ? {} : undefined;
                setDrag({ id: String(active.id), column: isColumn(active) });
            }}
            onDragOver={({ active, over }) => setDrag({
                id: String(active.id), column: isColumn(active), overId: over ? String(over.id) : undefined,
                place: isColumn(active) ? undefined : placeOf(columns, active, over, keyed.current !== undefined),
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
