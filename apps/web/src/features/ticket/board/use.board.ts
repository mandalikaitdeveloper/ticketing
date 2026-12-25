import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSetAtom } from "jotai";
import {
    TICKET_BOARD_ERROR, type RequestTicketBoardCardCreateDTO, type RequestTicketBoardCardMoveDTO,
    type RequestTicketBoardCardUpdateDTO, type RequestTicketBoardColumnNameDTO, type ResponseTicketBoardDTO,
} from "@ticketing/shared/ticket/board/board.schema";
import { apiErrorCode, type ApiClientError } from "@/lib/api";
import { errorAtom, notificationAtom } from "@/shared/store";
import { boardErrorText } from "./board.errors";
import { applyCardMove, applyColumnMove } from "./board.move";
import { boardMutationKey, boardQueries } from "./board.queries";
import * as service from "./board.service";

export const useBoard = (number: number, active: boolean) => useQuery(boardQueries.detail(number, active));

interface BoardWrite<Variables> {
    mutate: (variables: Variables) => Promise<ResponseTicketBoardDTO>;
    /** The new place shows before the answer. */
    optimistic?: (answer: ResponseTicketBoardDTO, variables: Variables) => ResponseTicketBoardDTO;
    success?: string;
    /** The caller shows this error in its own form, so the hook sends no toast. */
    shownInForm?: (error: ApiClientError) => boolean;
}

type BoardContext = { previous: ResponseTicketBoardDTO | undefined };

/**
 * One board write. All writes of one ticket share the scope, so they run and answer in the order of the clicks (BR22).
 * A running GET is cancelled before each cache write, and the board reloads once after the last write of the queue.
 */
function useActionBoardWrite<Variables>(number: number, { mutate, optimistic, success, shownInForm }: BoardWrite<Variables>) {
    const client = useQueryClient();
    const notify = useSetAtom(notificationAtom);
    const showError = useSetAtom(errorAtom);
    const { queryKey } = boardQueries.detail(number);
    const mutationKey = boardMutationKey(number);
    const cancel = () => client.cancelQueries({ queryKey, exact: true });

    return useMutation<ResponseTicketBoardDTO, ApiClientError, Variables, BoardContext>({
        mutationKey,
        scope: { id: `board-${number}` },
        mutationFn: mutate,
        onMutate: async (variables) => {
            // Only a write with no other write ahead of it holds a server answer to restore.
            const alone = client.isMutating({ mutationKey }) === 1;
            await cancel();
            const current = client.getQueryData(queryKey);
            if (optimistic && current) client.setQueryData(queryKey, optimistic(current, variables));
            return { previous: alone && optimistic ? current : undefined };
        },
        onSuccess: async (answer) => {
            await cancel();
            client.setQueryData(queryKey, answer);
            if (success) notify({ title: "Papan", message: success });
        },
        onError: (error, _variables, context) => {
            if (context?.previous) client.setQueryData(queryKey, context.previous);
            if (!shownInForm?.(error)) showError({ message: boardErrorText(error) });
        },
        onSettled: () => {
            // This write still counts as pending here, so 1 means the queue is empty. The reload is not awaited.
            if (client.isMutating({ mutationKey }) === 1) void client.invalidateQueries({ queryKey, exact: true, type: "all" });
        },
    });
}

export function useActionBoard(number: number) {
    return {
        create: useActionBoardWrite<void>(number, { mutate: () => service.create(number) }),
        moveColumn: useActionBoardWrite<{ columnId: string; position: number }>(number, {
            mutate: ({ columnId, position }) => service.moveColumn(number, columnId, { position }),
            optimistic: (answer, { columnId, position }) => applyColumnMove(answer, columnId, position),
        }),
        markDone: useActionBoardWrite<{ columnId: string }>(number, { mutate: ({ columnId }) => service.markDone(number, columnId) }),
        deleteColumn: useActionBoardWrite<{ columnId: string }>(number, {
            mutate: ({ columnId }) => service.deleteColumn(number, columnId), success: "Kolom dihapus.",
        }),
        moveCard: useActionBoardWrite<{ cardId: string; body: RequestTicketBoardCardMoveDTO }>(number, {
            mutate: ({ cardId, body }) => service.moveCard(number, cardId, body),
            optimistic: (answer, { cardId, body }) => applyCardMove(answer, cardId, body.column_id, body.position),
        }),
        deleteCard: useActionBoardWrite<{ cardId: string }>(number, {
            mutate: ({ cardId }) => service.deleteCard(number, cardId), success: "Kartu dihapus.",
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
            mutate: (body) => service.addColumn(number, body), success: "Kolom ditambahkan.", shownInForm: columnForm,
        }),
        rename: useActionBoardWrite<{ columnId: string; body: RequestTicketBoardColumnNameDTO }>(number, {
            mutate: ({ columnId, body }) => service.renameColumn(number, columnId, body), shownInForm: columnForm,
        }),
    };
}

export function useFormBoardCard(number: number) {
    return {
        add: useActionBoardWrite<RequestTicketBoardCardCreateDTO>(number, {
            mutate: (body) => service.addCard(number, body), success: "Kartu ditambahkan.", shownInForm: cardForm,
        }),
        update: useActionBoardWrite<{ cardId: string; body: RequestTicketBoardCardUpdateDTO }>(number, {
            mutate: ({ cardId, body }) => service.updateCard(number, cardId, body), success: "Kartu disimpan.", shownInForm: cardForm,
        }),
    };
}
