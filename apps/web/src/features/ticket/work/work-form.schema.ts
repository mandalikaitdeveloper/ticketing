import {
    RequestTicketCloseNoResponseSchema, RequestTicketReopenSchema, RequestTicketRequestInfoSchema, RequestTicketResolveSchema,
} from "@ticketing/shared/ticket/work/work.schema";

// The visible field of each dialog. `version` and `idempotency_key` are added at submit time, never typed.
// Each text action takes the schema of its own action, so its messages name its own field (Pertanyaan, Solusi, Penjelasan).
export const RequestInfoFieldsSchema = RequestTicketRequestInfoSchema.pick({ body: true });
export const ResolveFieldsSchema = RequestTicketResolveSchema.pick({ body: true });
export const ReopenFieldsSchema = RequestTicketReopenSchema.pick({ body: true });
export const CloseNoResponseFieldsSchema = RequestTicketCloseNoResponseSchema.pick({ reason: true });
