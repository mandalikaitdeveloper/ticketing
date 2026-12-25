import { z } from "zod";
import {
    BOARD_MAX_CARDS, RequestTicketBoardCardCreateSchema, RequestTicketBoardCardMoveSchema, RequestTicketBoardCardUpdateSchema,
    type RequestTicketBoardCardCreateDTO, type RequestTicketBoardCardMoveDTO, type RequestTicketBoardCardUpdateDTO,
    type ResponseTicketBoardCardDTO,
} from "@ticketing/shared/ticket/board/board.schema";

/** `SelectForm` needs a value for "no assignee"; the wire sends `null`. */
export const NO_ASSIGNEE = "none";

// The dialog edits all four fields, so each is required here. The limits, formats, and messages stay the shared ones.
export const CardFormSchema = z.object({
    title: RequestTicketBoardCardUpdateSchema.shape.title.unwrap(),
    notes: RequestTicketBoardCardUpdateSchema.shape.notes.unwrap(),
    // A cleared picker has no value; the converter sends `null`.
    target_date: RequestTicketBoardCardUpdateSchema.shape.target_date.unwrap().unwrap().optional(),
    assignee_id: z.union([z.literal(NO_ASSIGNEE), RequestTicketBoardCardUpdateSchema.shape.assignee_id.unwrap().unwrap()]),
});
export type CardFormValues = z.input<typeof CardFormSchema>;

// The field is `card_title`: a `title` field would repeat the DOM id of the ticket and card dialogs.
export const QuickAddFormSchema = z.object({ card_title: RequestTicketBoardCardCreateSchema.shape.title });
export type QuickAddFormValues = z.input<typeof QuickAddFormSchema>;

export const MoveFormSchema = z.object({
    column_id: RequestTicketBoardCardMoveSchema.shape.column_id,
    position: z.enum(["top", "bottom"]),
});
export type MoveFormValues = z.input<typeof MoveFormSchema>;

export const toCardFormValues = (card: ResponseTicketBoardCardDTO): CardFormValues => ({
    title: card.title,
    notes: card.notes,
    target_date: card.target_date ?? undefined,
    assignee_id: card.assignee?.id ?? NO_ASSIGNEE,
});

/** Only the changed fields, so a save never writes back a stale value of an untouched field (BR22). `null`: nothing changed. */
export function toCardUpdateRequest(values: CardFormValues, card: ResponseTicketBoardCardDTO): RequestTicketBoardCardUpdateDTO | null {
    const targetDate = values.target_date ?? null;
    const assigneeId = values.assignee_id === NO_ASSIGNEE ? null : values.assignee_id;
    const body: RequestTicketBoardCardUpdateDTO = {
        ...(values.title !== card.title && { title: values.title }),
        ...(values.notes !== card.notes && { notes: values.notes }),
        ...(targetDate !== card.target_date && { target_date: targetDate }),
        ...(assigneeId !== (card.assignee?.id ?? null) && { assignee_id: assigneeId }),
    };
    return Object.keys(body).length > 0 ? body : null;
}

export const toCardCreateRequest = (values: QuickAddFormValues, columnId: string): RequestTicketBoardCardCreateDTO =>
    ({ column_id: columnId, title: values.card_title });

/**
 * "Paling bawah" sends the last valid position, and the server puts it after the cards that the column holds then.
 * A count from the screen would miss a card whose create is still pending.
 */
export const toCardMoveRequest = (values: MoveFormValues): RequestTicketBoardCardMoveDTO =>
    ({ column_id: values.column_id, position: values.position === "top" ? 0 : BOARD_MAX_CARDS - 1 });

type Person = { id: string; name: string };

/**
 * The PIC and the helpers of the ticket. A stored assignee who left stays as a marked option (BR16): the flag of the board
 * answer is newer than a cached ticket detail.
 */
export function assigneeOptions(pic: Person | null, helpers: Person[], stored: ResponseTicketBoardCardDTO["assignee"]) {
    const left = stored && !stored.is_member ? stored.id : undefined;
    const options = [
        { value: NO_ASSIGNEE, label: "Tanpa pelaksana" },
        ...(pic ? [{ value: pic.id, label: `${pic.name} (PIC)` }] : []),
        ...helpers.map((helper) => ({ value: helper.id, label: helper.name })),
    ].filter((option) => option.value !== left);
    if (stored && !options.some((option) => option.value === stored.id)) {
        options.push({ value: stored.id, label: stored.is_member ? stored.name : `${stored.name} (bukan anggota tiket lagi)` });
    }
    return options;
}
