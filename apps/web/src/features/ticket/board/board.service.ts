import { apiFetch } from "@/lib/api";
import type {
    RequestTicketBoardCardCreateDTO, RequestTicketBoardCardMoveDTO, RequestTicketBoardCardUpdateDTO,
    RequestTicketBoardColumnMoveDTO, RequestTicketBoardColumnNameDTO, ResponseTicketBoardDTO,
} from "@ticketing/shared/ticket/board/board.schema";

const base = (number: number) => `/tickets/${number}/board`;
const columnPath = (number: number, id: string) => `${base(number)}/columns/${encodeURIComponent(id)}`;
const cardPath = (number: number, id: string) => `${base(number)}/cards/${encodeURIComponent(id)}`;

// Every write answers the whole board, the same shape as the read (api.md).
const send = (path: string, method: "POST" | "PATCH" | "DELETE", json?: object): Promise<ResponseTicketBoardDTO> =>
    apiFetch<ResponseTicketBoardDTO>(path, json === undefined ? { method } : { method, json });

export const get = (number: number): Promise<ResponseTicketBoardDTO> => apiFetch<ResponseTicketBoardDTO>(base(number));
// The create and done-mark bodies are strict empty objects (AB11).
export const create = (number: number): Promise<ResponseTicketBoardDTO> => send(base(number), "POST", {});

export const addColumn = (number: number, body: RequestTicketBoardColumnNameDTO): Promise<ResponseTicketBoardDTO> =>
    send(`${base(number)}/columns`, "POST", body);
export const renameColumn = (number: number, id: string, body: RequestTicketBoardColumnNameDTO): Promise<ResponseTicketBoardDTO> =>
    send(columnPath(number, id), "PATCH", body);
export const moveColumn = (number: number, id: string, body: RequestTicketBoardColumnMoveDTO): Promise<ResponseTicketBoardDTO> =>
    send(`${columnPath(number, id)}/move`, "POST", body);
export const markDone = (number: number, id: string): Promise<ResponseTicketBoardDTO> => send(`${columnPath(number, id)}/done`, "POST", {});
export const deleteColumn = (number: number, id: string): Promise<ResponseTicketBoardDTO> => send(columnPath(number, id), "DELETE");

export const addCard = (number: number, body: RequestTicketBoardCardCreateDTO): Promise<ResponseTicketBoardDTO> =>
    send(`${base(number)}/cards`, "POST", body);
export const updateCard = (number: number, id: string, body: RequestTicketBoardCardUpdateDTO): Promise<ResponseTicketBoardDTO> =>
    send(cardPath(number, id), "PATCH", body);
export const moveCard = (number: number, id: string, body: RequestTicketBoardCardMoveDTO): Promise<ResponseTicketBoardDTO> =>
    send(`${cardPath(number, id)}/move`, "POST", body);
export const deleteCard = (number: number, id: string): Promise<ResponseTicketBoardDTO> => send(cardPath(number, id), "DELETE");
