import {
    DndContext, DragOverlay, KeyboardSensor, MouseSensor, TouchSensor, useSensor, useSensors, type Active, type CollisionDetection,
    type DragEndEvent, type KeyboardCoordinateGetter,
} from "@dnd-kit/core";
import { SortableContext } from "@dnd-kit/sortable";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { ResponseTicketBoardCardDTO, ResponseTicketBoardColumnDTO } from "@ticketing/shared/ticket/board/board.schema";
import { cardAnnouncement, columnAnnouncement, DRAG_INSTRUCTIONS } from "@/features/ticket/board/board.announcements";
import {
    columnDropPosition, columnOfCard, dropTarget, keyboardCardStep, keyboardColumnStep, pointerOverId, type CardPlace,
} from "@/features/ticket/board/board.move";
import { cn } from "@/lib/utils";
import { CardFacts, type CardAction } from "./board-card";
import { BoardColumn, stillStrategy, type ColumnAction } from "./board-column";

const isColumn = (item: Active) => item.data.current?.type === "column";

/** The drag overlay is under the pointer, so the release check looks below it. */
const OVERLAY_CLASS = "board-drag-overlay";

/**
 * The scroll during a pointer drag. The dnd-kit default (a fifth of the width, 10 px each 5 ms) moves a narrow board by two
 * columns before the user can stop. Here: a narrow strip at the side edges, 400 px/s at the edge, faster past it.
 */
const AUTO_SCROLL = { acceleration: 2, threshold: { x: 0.05, y: 0.2 } };

const placeOf = (columns: ResponseTicketBoardColumnDTO[], active: Active, overId: string | undefined): CardPlace | undefined =>
    (overId ? dropTarget(columns, String(active.id), overId) : undefined) ?? undefined;

interface BoardColumnsProps {
    columns: ResponseTicketBoardColumnDTO[];
    editable: boolean;
    onColumnAction: (action: ColumnAction, column: ResponseTicketBoardColumnDTO) => void;
    onCardAction: (action: CardAction, card: ResponseTicketBoardCardDTO) => void;
    onMoveCard: (cardId: string, place: CardPlace) => void;
    onMoveColumn: (columnId: string, position: number) => void;
    footer: (columnId: string) => ReactNode;
}

export function BoardColumns({ columns, editable, onColumnAction, onCardAction, onMoveCard, onMoveColumn, footer }: BoardColumnsProps) {
    const [drag, setDrag] = useState<{ id: string; column: boolean; overId?: string; place?: CardPlace }>();
    const boardArea = useRef<HTMLDivElement>(null);
    // The target of a keyboard drag comes from the arrows and the columns, never from the nearest rect.
    const keyed = useRef<string>(undefined);
    const rects = useRef<Parameters<CollisionDetection>[0]["droppableRects"]>(undefined);
    // Where the mouse button or the finger came up. The sensors of dnd-kit do not report it.
    const release = useRef<{ x: number; y: number }>(undefined);
    // The finger that started a touch drag. Only its lift gives a release point.
    const touched = useRef<number>(undefined);
    // The target that `end` took. dnd-kit announces the drop right after `onDragEnd`, with the older `over`.
    const ended = useRef<string>(undefined);
    useEffect(() => {
        const mouse = (event: MouseEvent) => { release.current = { x: event.clientX, y: event.clientY }; };
        const touch = (event: TouchEvent) => {
            const finger = Array.from(event.changedTouches).find((item) => item.identifier === touched.current);
            release.current = finger && { x: finger.clientX, y: finger.clientY };
        };
        // Capture: these run before the sensor ends the drag.
        window.addEventListener("mouseup", mouse, true);
        window.addEventListener("touchend", touch, true);
        return () => {
            window.removeEventListener("mouseup", mouse, true);
            window.removeEventListener("touchend", touch, true);
        };
    }, []);
    // `over` is the live destination of a drag: the drop line and the announcement come from it.
    const collisions: CollisionDetection = ({ active, pointerCoordinates, droppableRects }) => {
        if (!pointerCoordinates) return [{ id: keyed.current ?? active.id }];
        const area = boardArea.current?.getBoundingClientRect();
        rects.current = droppableRects;
        const overId = area && pointerOverId(columns, { id: String(active.id), column: isColumn(active) }, pointerCoordinates, area,
            (id) => droppableRects.get(id));
        return overId ? [{ id: overId }] : [];
    };

    /** The top left of the drag overlay on the next target. Every target has its own point, so the sensor sees each step. */
    const arrowKeys: KeyboardCoordinateGetter = (event, { context }) => {
        if (!event.code.startsWith("Arrow")) return undefined;
        // Also an arrow with nowhere to go must not scroll the page during a drag.
        event.preventDefault();
        const { active, droppableRects } = context;
        if (!active) return undefined;
        const id = String(active.id);
        const current = keyed.current ?? id;
        const next = isColumn(active)
            ? keyboardColumnStep(columns, current, event.code)
            : keyboardCardStep(columns, id, current, event.code);
        const rect = next ? droppableRects.get(next) : undefined;
        if (!next || !rect) return undefined;
        keyed.current = next;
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

    const announce = (kind: "lift" | "over" | "drop" | "cancel", active: Active, overId?: string) =>
        isColumn(active)
            ? columnAnnouncement(kind, columns, String(active.id), overId ? columnDropPosition(columns, overId) : undefined)
            : cardAnnouncement(kind, columns, String(active.id), placeOf(columns, active, overId));

    /**
     * The target of a drag at its end. A pointer drag decides again from the release point (BR11): the last preview can be
     * older, and only the visible board counts, not a point under the sticky header or in a clipped part.
     */
    function endTarget({ active, over, activatorEvent }: DragEndEvent): string | undefined {
        // The board turned read only during the drag (BR6).
        if (!editable) return undefined;
        if (activatorEvent instanceof KeyboardEvent) return over ? String(over.id) : undefined;
        const point = release.current;
        const area = boardArea.current;
        if (!point || !area) return undefined;
        const found = document.elementsFromPoint(point.x, point.y).find((element) => !element.closest(`.${OVERLAY_CLASS}`));
        if (!found || !area.contains(found)) return undefined;
        return pointerOverId(columns, { id: String(active.id), column: isColumn(active) }, point, area.getBoundingClientRect(),
            (id) => rects.current?.get(id)) ?? undefined;
    }

    function end(event: DragEndEvent) {
        const { active } = event;
        const overId = endTarget(event);
        ended.current = overId;
        setDrag(undefined);
        const id = String(active.id);
        if (isColumn(active)) {
            const position = overId ? columnDropPosition(columns, overId) : -1;
            if (position >= 0 && position !== columns.findIndex((column) => column.id === id)) onMoveColumn(id, position);
            return;
        }
        const place = placeOf(columns, active, overId);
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
        <DndContext sensors={sensors} collisionDetection={collisions} autoScroll={AUTO_SCROLL}
            accessibility={{
                screenReaderInstructions: { draggable: DRAG_INSTRUCTIONS },
                announcements: {
                    onDragStart: ({ active }) => announce("lift", active),
                    onDragOver: ({ active, over }) => announce("over", active, over ? String(over.id) : undefined),
                    onDragEnd: ({ active }) => announce("drop", active, ended.current),
                    onDragCancel: ({ active }) => announce("cancel", active),
                },
            }}
            onDragStart={({ active, activatorEvent }) => {
                keyed.current = undefined;
                release.current = undefined;
                // Not `instanceof TouchEvent`: a browser without touch has no such class.
                touched.current = "changedTouches" in activatorEvent ? (activatorEvent as TouchEvent).changedTouches[0]?.identifier : undefined;
                setDrag({ id: String(active.id), column: isColumn(active) });
            }}
            onDragOver={({ active, over }) => setDrag({
                id: String(active.id), column: isColumn(active), overId: over ? String(over.id) : undefined,
                place: isColumn(active) ? undefined : placeOf(columns, active, over ? String(over.id) : undefined),
            })}
            onDragCancel={() => {
                release.current = undefined;
                setDrag(undefined);
            }}
            onDragEnd={end}>
            {/* No snap during a drag: the browser turns each small auto-scroll step into a jump to the next column. */}
            <div ref={boardArea} className={cn("flex min-w-0 gap-3 overflow-x-auto pb-3", !drag && "snap-x")}>
                <SortableContext items={columns.map((column) => column.id)} strategy={stillStrategy}>
                    {columns.map((column) => (
                        <BoardColumn key={column.id} column={column} count={columns.length} editable={editable}
                            draggingColumn={drag?.column ?? false} highlighted={targetColumn === column.id && drag?.id !== column.id}
                            dropIndex={dropIndex(column)} onColumnAction={onColumnAction} onCardAction={onCardAction}
                            footer={editable ? footer(column.id) : null} />
                    ))}
                </SortableContext>
            </div>
            <DragOverlay className={OVERLAY_CLASS}>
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
