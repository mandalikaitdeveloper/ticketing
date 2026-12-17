import type { z } from "zod";
import type {
    RequestTicketAssignSchema, RequestTicketChangePrioritySchema, RequestTicketChangeTypeSchema, RequestTicketReassignSchema,
    RequestTicketRejectSchema,
} from "@ticketing/shared/ticket/ticket.schema";

export * from "@ticketing/shared/ticket/ticket.schema";

// The body of an S5 write after `validate(...)`: `target_at` is a `Date` here and a string on the wire (`zDateTime`).
// The shared DTOs are the wire shape (`z.input`). The service reads the parsed shape. Internal types, not wire schemas.
export type ParsedTicketAssignDTO = z.output<typeof RequestTicketAssignSchema>;
export type ParsedTicketReassignDTO = z.output<typeof RequestTicketReassignSchema>;
export type ParsedTicketRejectDTO = z.output<typeof RequestTicketRejectSchema>;
export type ParsedTicketChangeTypeDTO = z.output<typeof RequestTicketChangeTypeSchema>;
export type ParsedTicketChangePriorityDTO = z.output<typeof RequestTicketChangePrioritySchema>;
