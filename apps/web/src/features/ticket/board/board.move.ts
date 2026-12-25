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
 * Where a dragged card lands: `overId` is a column (its empty area) or a card. `position` is the index in the final list.
 * `below` says that the dragged card sits under the middle of the card below the pointer; it counts only across columns.
 */
export function dropTarget(columns: ResponseTicketBoardColumnDTO[], cardId: string, overId: string, below: boolean): CardPlace | null {
    const source = columnOfCard(columns, cardId);
    const target = columns.find((column) => column.id === overId) ?? columnOfCard(columns, overId);
    if (!source || !target) return null;
    const same = source.id === target.id;
    const index = target.cards.findIndex((card) => card.id === overId);
    if (index === -1) return { columnId: target.id, position: target.cards.length - (same ? 1 : 0) };
    return { columnId: target.id, position: index + (!same && below ? 1 : 0) };
}

export const columnDropPosition = (columns: ResponseTicketBoardColumnDTO[], overId: string): number => {
    const column = columns.find((item) => item.id === overId) ?? columnOfCard(columns, overId);
    return column ? columns.indexOf(column) : -1;
};

const OPEN_STATUSES: ReadonlySet<string> = new Set(["new", "in_progress", "waiting_requester"]);

/** The write window of BR6. Display only: `can_edit` of the board answer decides the controls. */
export const isBoardWindowOpen = (ticket: { status: string; assignee: { id: string } | null }): boolean =>
    ticket.assignee !== null && OPEN_STATUSES.has(ticket.status);
