import type { TicketPriority } from "@prisma/client";
import prisma from "../../../../config/prisma.js";
import type { RequestTargetDefaultDTO, ResponseTargetDefaultDTO } from "./target-default.schema.js";

const TX_OPTIONS = { maxWait: 10_000, timeout: 30_000 } as const;

/**
 * The three rows of `ticket_target_defaults`, one for each priority (data.md → Delete strategy: never deleted, so a missing
 * row is a data fault). The fixed order of the writes is the lock order: two parallel saves never deadlock (D14).
 */
const PRIORITY_FIELDS = [
    ["high", "high_hours"],
    ["medium", "medium_hours"],
    ["low", "low_hours"],
] as const satisfies readonly (readonly [TicketPriority, keyof RequestTargetDefaultDTO])[];

// A data fault, not a client error: a plain Error reaches the unhandled path of errorHandler, which logs it and answers a generic 500 (E04).
const defaultMissing = () => new Error("ticket_target_defaults row is missing");

/** The default hours of every priority (BR10, AC27). No cache: a change shows at once. A missing row is an error, never an invented value. */
export async function getTargetDefaults(): Promise<ResponseTargetDefaultDTO> {
    const rows = await prisma.ticketTargetDefault.findMany({ select: { priority: true, resolution_hours: true } });
    const hours = new Map(rows.map((row) => [row.priority, row.resolution_hours]));
    const high = hours.get("high");
    const medium = hours.get("medium");
    const low = hours.get("low");
    if (high === undefined || medium === undefined || low === undefined) throw defaultMissing();
    return { high_hours: high, medium_hours: medium, low_hours: low };
}

/**
 * Replace the three default hours in one transaction (D03). The last write wins: no version (api.md → Default hours).
 * The change affects the next proposal only; a stored target never moves (BR10, AC28). The controller writes the activity log.
 */
export async function saveTargetDefaults(body: RequestTargetDefaultDTO): Promise<ResponseTargetDefaultDTO> {
    await prisma.$transaction(async (tx) => {
        for (const [priority, field] of PRIORITY_FIELDS) {
            // The loop is three fixed writes in a fixed order on purpose, not a per-row read (D09).
            const result = await tx.ticketTargetDefault.updateMany({ where: { priority }, data: { resolution_hours: body[field] } });
            if (result.count !== 1) throw defaultMissing();
        }
    }, TX_OPTIONS);
    return { high_hours: body.high_hours, medium_hours: body.medium_hours, low_hours: body.low_hours };
}
