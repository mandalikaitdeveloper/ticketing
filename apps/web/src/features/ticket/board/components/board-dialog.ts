import type { ResponseTicketBoardCardDTO, ResponseTicketBoardColumnDTO } from "@ticketing/shared/ticket/board/board.schema";

/** The one open dialog of the board. It keeps the card or column as the person saw it when it opened. */
export type BoardDialog =
    | { kind: "add-column" }
    | { kind: "rename-column"; column: ResponseTicketBoardColumnDTO }
    | { kind: "delete-column"; column: ResponseTicketBoardColumnDTO }
    // `returnId` is the control that opened the dialog, the title or the card menu.
    | { kind: "card"; card: ResponseTicketBoardCardDTO; editable: boolean; returnId: string }
    | { kind: "move-card"; card: ResponseTicketBoardCardDTO }
    | { kind: "delete-card"; card: ResponseTicketBoardCardDTO };
