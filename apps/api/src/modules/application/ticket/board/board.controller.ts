import { stripControlCharacters } from "@ticketing/shared/lib/text";
import type { Context } from "hono";
import { logActivity } from "../../../../lib/activity-logger.js";
import { sendSuccess } from "../../../../lib/api.response.js";
import { getValidated } from "../../../../lib/validator.js";
import { sessionActor, sessionSub } from "../internal/session.shared.js";
import type {
    ParamTicketBoardCardDTO, ParamTicketBoardColumnDTO, ParamTicketBoardDTO,
    RequestTicketBoardCardCreateDTO, RequestTicketBoardCardMoveDTO, RequestTicketBoardCardUpdateDTO,
    RequestTicketBoardColumnCreateDTO, RequestTicketBoardColumnMoveDTO, RequestTicketBoardColumnRenameDTO,
} from "./board.schema.js";
import * as boardService from "./board.service.js";

/**
 * Every write answers the whole board (api.md → Endpoints). The activity log row is written after the service succeeded, and only when
 * the service reports a change (S02, R002, BR21): the done mark on the done column changes nothing and writes no row. The text is
 * `Papan TKT-<n>: <change>`. The change text holds no user value except the card title of a card delete (Q17, BR4). That title loses its
 * control characters first, so a title cannot forge a line in the log (S26, L139). The log is best effort: `logActivity` keeps the
 * change when the insert fails and writes the same data to the server log (BR21, Q18).
 */
const logText = (number: number, change: string): string => `Papan TKT-${number}: ${stripControlCharacters(change)}`;

export const getBoardHandler = async (c: Context) => {
    const { number } = getValidated<ParamTicketBoardDTO>(c, "param");
    return sendSuccess(c, await boardService.getBoard(sessionSub(c), number, sessionActor(c)), 200);
};

export const createBoardHandler = async (c: Context) => {
    const { number } = getValidated<ParamTicketBoardDTO>(c, "param");
    const result = await boardService.createBoard(sessionSub(c), number, sessionActor(c));
    if (result.change !== null) await logActivity(c, "CREATE", logText(number, result.change));
    return sendSuccess(c, result.answer, 201);
};

export const addColumnHandler = async (c: Context) => {
    const { number } = getValidated<ParamTicketBoardDTO>(c, "param");
    const body = getValidated<RequestTicketBoardColumnCreateDTO>(c, "json");
    const result = await boardService.addColumn(sessionSub(c), number, body, sessionActor(c));
    if (result.change !== null) await logActivity(c, "CREATE", logText(number, result.change));
    return sendSuccess(c, result.answer, 201);
};

export const renameColumnHandler = async (c: Context) => {
    const { number, column_id } = getValidated<ParamTicketBoardColumnDTO>(c, "param");
    const body = getValidated<RequestTicketBoardColumnRenameDTO>(c, "json");
    const result = await boardService.renameColumn(sessionSub(c), number, column_id, body, sessionActor(c));
    if (result.change !== null) await logActivity(c, "UPDATE", logText(number, result.change));
    return sendSuccess(c, result.answer, 200);
};

export const moveColumnHandler = async (c: Context) => {
    const { number, column_id } = getValidated<ParamTicketBoardColumnDTO>(c, "param");
    const body = getValidated<RequestTicketBoardColumnMoveDTO>(c, "json");
    const result = await boardService.moveColumn(sessionSub(c), number, column_id, body, sessionActor(c));
    if (result.change !== null) await logActivity(c, "UPDATE", logText(number, result.change));
    return sendSuccess(c, result.answer, 200);
};

export const markColumnDoneHandler = async (c: Context) => {
    const { number, column_id } = getValidated<ParamTicketBoardColumnDTO>(c, "param");
    const result = await boardService.markColumnDone(sessionSub(c), number, column_id, sessionActor(c));
    if (result.change !== null) await logActivity(c, "UPDATE", logText(number, result.change));
    return sendSuccess(c, result.answer, 200);
};

export const deleteColumnHandler = async (c: Context) => {
    const { number, column_id } = getValidated<ParamTicketBoardColumnDTO>(c, "param");
    const result = await boardService.deleteColumn(sessionSub(c), number, column_id, sessionActor(c));
    if (result.change !== null) await logActivity(c, "DELETE", logText(number, result.change));
    return sendSuccess(c, result.answer, 200);
};

export const addCardHandler = async (c: Context) => {
    const { number } = getValidated<ParamTicketBoardDTO>(c, "param");
    const body = getValidated<RequestTicketBoardCardCreateDTO>(c, "json");
    const result = await boardService.addCard(sessionSub(c), number, body, sessionActor(c));
    if (result.change !== null) await logActivity(c, "CREATE", logText(number, result.change));
    return sendSuccess(c, result.answer, 201);
};

export const updateCardHandler = async (c: Context) => {
    const { number, card_id } = getValidated<ParamTicketBoardCardDTO>(c, "param");
    const body = getValidated<RequestTicketBoardCardUpdateDTO>(c, "json");
    const result = await boardService.updateCard(sessionSub(c), number, card_id, body, sessionActor(c));
    if (result.change !== null) await logActivity(c, "UPDATE", logText(number, result.change));
    return sendSuccess(c, result.answer, 200);
};

export const moveCardHandler = async (c: Context) => {
    const { number, card_id } = getValidated<ParamTicketBoardCardDTO>(c, "param");
    const body = getValidated<RequestTicketBoardCardMoveDTO>(c, "json");
    const result = await boardService.moveCard(sessionSub(c), number, card_id, body, sessionActor(c));
    if (result.change !== null) await logActivity(c, "UPDATE", logText(number, result.change));
    return sendSuccess(c, result.answer, 200);
};

export const deleteCardHandler = async (c: Context) => {
    const { number, card_id } = getValidated<ParamTicketBoardCardDTO>(c, "param");
    const result = await boardService.deleteCard(sessionSub(c), number, card_id, sessionActor(c));
    if (result.change !== null) await logActivity(c, "DELETE", logText(number, result.change));
    return sendSuccess(c, result.answer, 200);
};
