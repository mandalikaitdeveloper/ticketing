import type { ResponseTicketBoardCardDTO, ResponseTicketBoardColumnDTO } from "@ticketing/shared/ticket/board/board.schema";

/** The one open dialog of the board. It keeps the card or column as the person saw it when it opened. */
export type BoardDialog =
    | { kind: "add-column" }
    | { kind: "rename-column"; column: ResponseTicketBoardColumnDTO }
    | { kind: "delete-column"; column: ResponseTicketBoardColumnDTO }
    | { kind: "card"; card: ResponseTicketBoardCardDTO; editable: boolean }
    | { kind: "move-card"; card: ResponseTicketBoardCardDTO }
    | { kind: "delete-card"; card: ResponseTicketBoardCardDTO };
