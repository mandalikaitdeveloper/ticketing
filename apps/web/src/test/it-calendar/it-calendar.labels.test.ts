import { describe, expect, test } from "vitest";
import { CALENDAR_LABEL } from "@ticketing/shared/it-calendar/it-calendar.schema";
import { TICKET_PRIORITY, TICKET_TYPE } from "@ticketing/shared/enums";
import {
    CALENDAR_LABEL_CLASS,
    CALENDAR_LABEL_TEXT,
    CALENDAR_PRIORITY_TEXT,
    CALENDAR_TYPE_TEXT,
} from "@/features/it-calendar/it-calendar.labels";

describe("it-calendar.labels", () => {
    test("each label has its Indonesian text", () => {
        expect(CALENDAR_LABEL_TEXT).toEqual({
            scheduled: "Dijadwalkan",
            in_progress: "Dikerjakan",
            waiting_requester: "Menunggu Pemohon",
            done: "Selesai",
        });
    });

    test("each label has a token class from the existing status tokens (DS-C08)", () => {
        for (const label of CALENDAR_LABEL) expect(CALENDAR_LABEL_CLASS[label]).toBeTruthy();
        expect(CALENDAR_LABEL_CLASS.scheduled).toContain("info");
        expect(CALENDAR_LABEL_CLASS.in_progress).toContain("warning");
        expect(CALENDAR_LABEL_CLASS.waiting_requester).toContain("warning");
        expect(CALENDAR_LABEL_CLASS.done).toContain("success");
    });

    test("every priority and every type has a text", () => {
        for (const priority of TICKET_PRIORITY) expect(CALENDAR_PRIORITY_TEXT[priority]).toBeTruthy();
        for (const type of TICKET_TYPE) expect(CALENDAR_TYPE_TEXT[type]).toBeTruthy();
        expect(CALENDAR_PRIORITY_TEXT.medium).toBe("Sedang");
        expect(CALENDAR_TYPE_TEXT.incident).toBe("Gangguan");
    });
});
