import { z } from "zod";
import { RequestTicketReplySchema } from "@ticketing/shared/ticket/reply/reply.schema";
import { RequestTicketCloseNoResponseSchema } from "@ticketing/shared/ticket/work/work.schema";

// The visible field of each dialog. `version` and `idempotency_key` are added at submit time, never typed.
// The form field is `text`, not `body`: the reply composer on the same page owns the DOM id `body` (FF02, form-only name).
export const TextActionFieldsSchema = z.object({ text: RequestTicketReplySchema.shape.body });
export const CloseNoResponseFieldsSchema = RequestTicketCloseNoResponseSchema.pick({ reason: true });

/** The form field that carries each wire field of the server 422 details. */
export const TEXT_ACTION_FIELD_MAP = { body: "text" } as const;
