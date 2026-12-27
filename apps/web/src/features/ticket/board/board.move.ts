import type { ResponseTicketBoardColumnDTO, ResponseTicketBoardDTO } from "@ticketing/shared/ticket/board/board.schema";

const numbered = <Item extends { position: number }>(items: Item[]): Item[] => items.map((item, position) => ({ ...item, position }));

function progressOf(columns: ResponseTicketBoardColumnDTO[]) {
    return {
        done: columns.find((column) => column.is_done)?.cards.length ?? 0,
        total: columns.reduce((sum, column) => sum + column.cards.length, 0),
    };
}

/** The optimistic answer of a card move. `position` is the index in the final list (flow.md → Order). */
export function applyCardMove(answer: ResponseTicketBoardDTO, cardId: string, columnId: string, position: number): ResponseTicketBoardDTO {
    const card = answer.board?.columns.flatMap((column) => column.cards).find((item) => item.id === cardId);
    if (!answer.board || !card || !answer.board.columns.some((column) => column.id === columnId)) return answer;
    const columns = answer.board.columns.map((column) => {
        const cards = column.cards.filter((item) => item.id !== cardId);
        // A card in the done column is never late. The server answer gives the mark of the other columns.
        if (column.id === columnId) cards.splice(position, 0, column.is_done ? { ...card, is_late: false } : card);
        return { ...column, cards: numbered(cards) };
    });
    return { ...answer, board: { ...answer.board, columns, progress: progressOf(columns) } };
}

export function applyColumnMove(answer: ResponseTicketBoardDTO, columnId: string, position: number): ResponseTicketBoardDTO {
    const moved = answer.board?.columns.find((column) => column.id === columnId);
    if (!answer.board || !moved) return answer;
    const columns = answer.board.columns.filter((column) => column !== moved);
    columns.splice(position, 0, moved);
    return { ...answer, board: { ...answer.board, columns: numbered(columns) } };
}

export interface CardPlace { columnId: string; position: number }

export const columnOfCard = (columns: ResponseTicketBoardColumnDTO[], cardId: string) =>
    columns.find((column) => column.cards.some((card) => card.id === cardId));

/**
 * The `overId` of a card drop at `position` of `target`: the card that holds that row, or the column for its end.
 * `dropTarget` reads it back as the same place.
 */
const overIdAt = (target: ResponseTicketBoardColumnDTO, position: number): string => target.cards[position]?.id ?? target.id;

/** Where a dragged card lands: `overId` is a column (its end) or a card. `position` is the index in the final list. */
export function dropTarget(columns: ResponseTicketBoardColumnDTO[], cardId: string, overId: string): CardPlace | null {
    const source = columnOfCard(columns, cardId);
    const target = columns.find((column) => column.id === overId) ?? columnOfCard(columns, overId);
    if (!source || !target) return null;
    const index = target.cards.findIndex((card) => card.id === overId);
    if (index === -1) return { columnId: target.id, position: target.cards.length - (source.id === target.id ? 1 : 0) };
    return { columnId: target.id, position: index };
}

export const columnDropPosition = (columns: ResponseTicketBoardColumnDTO[], overId: string): number => {
    const column = columns.find((item) => item.id === overId) ?? columnOfCard(columns, overId);
    return column ? columns.indexOf(column) : -1;
};

const COLUMN_STEPS: Readonly<Record<string, number>> = { ArrowLeft: -1, ArrowRight: 1 };
const ROW_STEPS: Readonly<Record<string, number>> = { ArrowUp: -1, ArrowDown: 1 };

/**
 * One arrow press of a keyboard card drag: the next `overId` for `dropTarget`, or null when the arrow has nowhere to go.
 * Left and Right take the neighbor column and keep the row where it can. Up and Down move one row inside the column.
 */
export function keyboardCardStep(columns: ResponseTicketBoardColumnDTO[], cardId: string, overId: string, key: string): string | null {
    const source = columnOfCard(columns, cardId);
    const place = dropTarget(columns, cardId, overId);
    if (!source || !place) return null;
    const index = columns.findIndex((column) => column.id === place.columnId);
    const target = columns[index + (COLUMN_STEPS[key] ?? 0)];
    if (!target || (!(key in COLUMN_STEPS) && !(key in ROW_STEPS))) return null;
    const end = target.cards.length - (target.id === source.id ? 1 : 0);
    const position = key in COLUMN_STEPS ? Math.min(place.position, end) : place.position + ROW_STEPS[key]!;
    if (position < 0 || position > end) return null;
    return overIdAt(target, position);
}

/** One arrow press of a keyboard column drag: the column one place left or right, or null. */
export function keyboardColumnStep(columns: ResponseTicketBoardColumnDTO[], overId: string, key: string): string | null {
    const index = columnDropPosition(columns, overId);
    const step = COLUMN_STEPS[key];
    return index < 0 || step === undefined ? null : columns[index + step]?.id ?? null;
}

export interface Area { left: number; top: number; width: number; height: number }

/** Half of the gap between two columns (`gap-3`), so a pointer in the gap takes the nearer column. */
const HALF_COLUMN_GAP = 6;

/**
 * The `overId` under a mouse or touch pointer, or null outside the board. A dragged card takes the row after the other
 * cards whose middle is above the pointer: a gap means the slot at that gap, and below the last card means the end.
 */
export function pointerOverId(
    columns: ResponseTicketBoardColumnDTO[], drag: { id: string; column: boolean }, pointer: { x: number; y: number },
    board: Area, rectOf: (id: string) => Area | undefined,
): string | null {
    const within = (value: number, start: number, size: number) => value >= start && value <= start + size;
    if (!within(pointer.x, board.left, board.width) || !within(pointer.y, board.top, board.height)) return null;
    const target = columns.find((column) => {
        const rect = rectOf(column.id);
        return rect !== undefined && within(pointer.x, rect.left - HALF_COLUMN_GAP, rect.width + 2 * HALF_COLUMN_GAP);
    });
    if (!target) return null;
    if (drag.column) return target.id;
    const position = target.cards.filter((card) => {
        const rect = card.id === drag.id ? undefined : rectOf(card.id);
        return rect !== undefined && rect.top + rect.height / 2 < pointer.y;
    }).length;
    return overIdAt(target, position);
}

const OPEN_STATUSES: ReadonlySet<string> = new Set(["new", "in_progress", "waiting_requester"]);

/** The write window of BR6. Display only: `can_edit` of the board answer decides the controls. */
export const isBoardWindowOpen = (ticket: { status: string; assignee: { id: string } | null }): boolean =>
    ticket.assignee !== null && OPEN_STATUSES.has(ticket.status);
