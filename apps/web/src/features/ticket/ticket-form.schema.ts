import { z } from "zod";
import { RequestTicketCreateSchema } from "@ticketing/shared/ticket/ticket.schema";

// The same four fields are used in both modes. The page supplies the key or version separately.
export const TicketFieldsSchema = RequestTicketCreateSchema.omit({ idempotency_key: true });
export type TicketFieldsValues = z.input<typeof TicketFieldsSchema>;
