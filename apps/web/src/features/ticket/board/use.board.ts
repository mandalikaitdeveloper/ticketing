import { useIsMutating, useMutation, useMutationState, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSetAtom } from "jotai";
import {
    TICKET_BOARD_ERROR, type RequestTicketBoardCardCreateDTO, type RequestTicketBoardCardMoveDTO,
    type RequestTicketBoardCardUpdateDTO, type RequestTicketBoardColumnNameDTO, type ResponseTicketBoardDTO,
} from "@ticketing/shared/ticket/board/board.schema";
import { apiErrorCode, type ApiClientError } from "@/lib/api";
import { errorAtom, notificationAtom } from "@/shared/store";
import { boardErrorText } from "./board.errors";
import { applyCardMove, applyColumnMove } from "./board.move";
import { boardMutationKey, boardQueries, type BoardRead } from "./board.queries";
import * as service from "./board.service";

export const useBoard = (number: number, active: boolean) => useQuery(boardQueries.detail(number, active));

type CardMove = { cardId: string; body: RequestTicketBoardCardMoveDTO };
type ColumnMove = { columnId: string; position: number };

/**
 * The board to show: the last server answer with the pending moves on top, in queue order. The cache holds server answers only,
 * so a failed move disappears by itself and a newer answer is never overwritten by an older board.
 */
export function useShownBoard(number: number, answer: ResponseTicketBoardDTO | null | undefined): ResponseTicketBoardDTO | undefined {
    const pending = useMutationState({
        filters: { mutationKey: boardMutationKey(number), status: "pending" },
        select: (mutation) => ({ kind: mutation.options.mutationKey?.at(-1), variables: mutation.state.variables }),
    });
    return pending.reduce((board, { kind, variables }) => {
        if (!board) return board;
        if (kind === "moveCard") {
            const { cardId, body } = variables as CardMove;
            return applyCardMove(board, cardId, body.column_id, body.position);
        }
        if (kind === "moveColumn") {
            const { columnId, position } = variables as ColumnMove;
            return applyColumnMove(board, columnId, position);
        }
        return board;
    }, answer ?? undefined);
}

const EDIT_REFUSED_CODES: ReadonlySet<string> = new Set([TICKET_BOARD_ERROR.BOARD_READ_ONLY, TICKET_BOARD_ERROR.BOARD_EDIT_FORBIDDEN]);

interface BoardWrite<Variables> {
    /** The last part of the mutation key. `useShownBoard` reads it to show a pending move. */
    kind: string;
    mutate: (variables: Variables) => Promise<ResponseTicketBoardDTO>;
    success?: string;
    /** The caller shows this error in its own form, so the hook sends no toast. */
    shownInForm?: (error: ApiClientError) => boolean;
}

/**
 * One board write. All writes of one ticket share the scope, so they run and answer in the order of the clicks (BR22).
 * A running GET is cancelled at the start and before the answer, and the board reloads once after the last write of the queue.
 */
function useActionBoardWrite<Variables>(number: number, { kind, mutate, success, shownInForm }: BoardWrite<Variables>) {
    const client = useQueryClient();
    const notify = useSetAtom(notificationAtom);
    const showError = useSetAtom(errorAtom);
    const { queryKey } = boardQueries.detail(number);
    const writes = boardMutationKey(number);
    const cancel = () => client.cancelQueries({ queryKey, exact: true });

    return useMutation<ResponseTicketBoardDTO, ApiClientError, Variables>({
        mutationKey: [...writes, kind],
        scope: { id: `board-${number}` },
        mutationFn: mutate,
        onMutate: cancel,
        onSuccess: async (answer) => {
            await cancel();
            // Only over a GET answer. The write answer is not a read, so it keeps `readAt` (BR3), and only a GET tells whether
            // the viewer may still edit: the answer can be older than the last GET.
            // `setQueryData` clears the error of a failed GET, so the answer keeps that fact until the next GET (BR19).
            const failed = client.getQueryState(queryKey)?.status === "error";
            client.setQueryData<BoardRead>(queryKey, (read) => read && {
                ...answer, can_edit: read.can_edit, readAt: read.readAt, readFailed: failed || read.readFailed,
            });
            if (success) notify({ title: "Papan", message: success });
        },
        onError: async (error) => {
            // The server refused the edit right. The controls go off now and come back only with a GET answer,
            // so a failed reload never leaves an editable board on screen (BR5, BR6). A GET that started before the refusal
            // can hold the old right, so it is cancelled first. The fact of a failed GET stays (BR19).
            const code = apiErrorCode(error) ?? "";
            if (EDIT_REFUSED_CODES.has(code)) {
                await cancel();
                const failed = client.getQueryState(queryKey)?.status === "error";
                client.setQueryData<BoardRead>(queryKey, (read) => read && {
                    ...read, can_edit: false, editRefused: code, readFailed: failed || read.readFailed,
                });
            }
            if (!shownInForm?.(error)) showError({ message: boardErrorText(error) });
        },
        onSettled: () => {
            // This write still counts as pending here, so 1 means the queue is empty. The reload is not awaited.
            if (client.isMutating({ mutationKey: writes }) === 1) void client.invalidateQueries({ queryKey, exact: true, type: "all" });
        },
    });
}

export function useActionBoard(number: number) {
    return {
        create: useActionBoardWrite<void>(number, { kind: "create", mutate: () => service.create(number) }),
        moveColumn: useActionBoardWrite<ColumnMove>(number, {
            kind: "moveColumn", mutate: ({ columnId, position }) => service.moveColumn(number, columnId, { position }),
        }),
        markDone: useActionBoardWrite<{ columnId: string }>(number, {
            kind: "markDone", mutate: ({ columnId }) => service.markDone(number, columnId),
        }),
        deleteColumn: useActionBoardWrite<{ columnId: string }>(number, {
            kind: "deleteColumn", mutate: ({ columnId }) => service.deleteColumn(number, columnId), success: "Kolom dihapus.",
        }),
        moveCard: useActionBoardWrite<CardMove>(number, {
            kind: "moveCard", mutate: ({ cardId, body }) => service.moveCard(number, cardId, body),
        }),
        deleteCard: useActionBoardWrite<{ cardId: string }>(number, {
            kind: "deleteCard", mutate: ({ cardId }) => service.deleteCard(number, cardId), success: "Kartu dihapus.",
        }),
    };
}

const COLUMN_FORM_CODES: ReadonlySet<string> = new Set([
    TICKET_BOARD_ERROR.BOARD_COLUMN_NAME_TAKEN, TICKET_BOARD_ERROR.BOARD_COLUMN_LIMIT, TICKET_BOARD_ERROR.BOARD_READ_ONLY,
]);
const columnForm = (error: ApiClientError) => error.status === 422 || COLUMN_FORM_CODES.has(apiErrorCode(error) ?? "");
const cardForm = (error: ApiClientError) => error.status === 422;

export function useFormBoardColumn(number: number) {
    return {
        add: useActionBoardWrite<RequestTicketBoardColumnNameDTO>(number, {
            kind: "addColumn", mutate: (body) => service.addColumn(number, body), success: "Kolom ditambahkan.", shownInForm: columnForm,
        }),
        rename: useActionBoardWrite<{ columnId: string; body: RequestTicketBoardColumnNameDTO }>(number, {
            kind: "renameColumn", mutate: ({ columnId, body }) => service.renameColumn(number, columnId, body), shownInForm: columnForm,
        }),
    };
}

/**
 * Whether a card create of this ticket is pending, also one that an earlier mount of the form started.
 * `isAdding` reads it at once, before the next render.
 */
export function useBoardCardAdding(number: number) {
    const client = useQueryClient();
    const filters = { mutationKey: [...boardMutationKey(number), "addCard"] };
    return { adding: useIsMutating(filters) > 0, isAdding: () => client.isMutating(filters) > 0 };
}

export function useFormBoardCard(number: number) {
    return {
        add: useActionBoardWrite<RequestTicketBoardCardCreateDTO>(number, {
            kind: "addCard", mutate: (body) => service.addCard(number, body), success: "Kartu ditambahkan.", shownInForm: cardForm,
        }),
        update: useActionBoardWrite<{ cardId: string; body: RequestTicketBoardCardUpdateDTO }>(number, {
            kind: "updateCard", mutate: ({ cardId, body }) => service.updateCard(number, cardId, body), success: "Kartu disimpan.", shownInForm: cardForm,
        }),
    };
}
