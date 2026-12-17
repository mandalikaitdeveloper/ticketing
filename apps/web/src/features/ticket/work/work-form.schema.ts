import { RequestTicketReplySchema } from "@ticketing/shared/ticket/reply/reply.schema";
import { RequestTicketCloseNoResponseSchema } from "@ticketing/shared/ticket/work/work.schema";

// The visible field of each dialog. `version` and `idempotency_key` are added at submit time, never typed.
export const TextActionFieldsSchema = RequestTicketReplySchema.pick({ body: true });
export const CloseNoResponseFieldsSchema = RequestTicketCloseNoResponseSchema.pick({ reason: true });
