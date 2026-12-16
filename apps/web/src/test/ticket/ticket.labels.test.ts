import { expect, it } from "vitest";
import { TICKET_CHANGE_TYPE, TICKET_STATUS, TICKET_TYPE } from "@ticketing/shared/enums";
import { TICKET_CHANGE_LABELS, TICKET_STATUS_LABELS, TICKET_TYPE_LABELS, ticketNumber } from "@/features/ticket/ticket.labels";

it("maps the locked ticket enums and formats the identifier", () => {
    expect(Object.keys(TICKET_STATUS_LABELS)).toEqual([...TICKET_STATUS]);
    expect(Object.keys(TICKET_TYPE_LABELS)).toEqual([...TICKET_TYPE]);
    expect(Object.keys(TICKET_CHANGE_LABELS)).toEqual([...TICKET_CHANGE_TYPE]);
    expect(ticketNumber(42)).toBe("TKT-42");
});
