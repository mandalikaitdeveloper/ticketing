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
