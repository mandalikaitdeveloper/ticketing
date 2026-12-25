import type {
    ResponseTicketBoardCardDTO, ResponseTicketBoardColumnDTO, ResponseTicketBoardDTO,
} from "@ticketing/shared/ticket/board/board.schema";

const person = { id: "p-dimas", name: "Dimas Staf IT" };
export const ids = {
    todo: "11111111-1111-4111-8111-111111111111",
    doing: "22222222-2222-4222-8222-222222222222",
    done: "33333333-3333-4333-8333-333333333333",
    a: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    b: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
    c: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
};

export function makeCard(overrides: Partial<ResponseTicketBoardCardDTO> = {}): ResponseTicketBoardCardDTO {
    return {
        id: ids.a, title: "Siapkan server", notes: "", target_date: null, is_late: false, position: 0, assignee: null,
        created_by: person, updated_by: person,
        created_at: new Date("2026-12-21T02:12:00Z"), updated_at: new Date("2026-12-24T08:40:00Z"),
        ...overrides,
    };
}

export function makeColumn(overrides: Partial<ResponseTicketBoardColumnDTO> = {}): ResponseTicketBoardColumnDTO {
    return { id: ids.todo, name: "Belum mulai", position: 0, is_done: false, cards: [], ...overrides };
}

/** Three default columns: cards A and B in "Belum mulai", card C in the done column. */
export function makeBoard(canEdit = true): ResponseTicketBoardDTO {
    return {
        can_edit: canEdit,
        board: {
            created_at: new Date("2026-12-21T02:00:00Z"),
            progress: { done: 1, total: 3 },
            columns: [
                makeColumn({ cards: [makeCard(), makeCard({ id: ids.b, title: "Uji ekspor", position: 1 })] }),
                makeColumn({ id: ids.doing, name: "Dikerjakan", position: 1 }),
                makeColumn({ id: ids.done, name: "Selesai", position: 2, is_done: true, cards: [makeCard({ id: ids.c, title: "Reproduksi galat" })] }),
            ],
        },
    };
}

/** The card titles of each column, in order. */
export const layout = (answer: ResponseTicketBoardDTO | null | undefined) =>
    answer?.board?.columns.map((column) => [column.name, column.cards.map((card) => card.title)]);

/** A board that an earlier visit left in the cache: its GET answered a minute ago. */
export const cached = (answer: ResponseTicketBoardDTO = makeBoard()) => ({ ...answer, readAt: Date.now() - 60_000 });
