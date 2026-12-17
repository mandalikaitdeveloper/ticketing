import { describe, expect, it } from "vitest";
import { dateLabel } from "@/features/integration-client/components/api-key-table";
import { lastUsedLabel } from "@/features/integration-client/components/table/columns";

// apiFetch returns JSON text: the dates of the answer are ISO strings although the DTO type says Date.
const wire = (date: Date): string => JSON.parse(JSON.stringify(date)) as string;

describe("integration client date labels with the wire shape", () => {
    it("dateLabel formats an ISO string like a Date", () => {
        const date = new Date("2026-12-16T03:00:00Z");
        expect(dateLabel(wire(date))).toBe(dateLabel(date));
        expect(dateLabel(wire(date))).toBe("16 Des 2026");
    });

    it("lastUsedLabel reads an ISO string and keeps the empty label", () => {
        expect(lastUsedLabel(wire(new Date(Date.now() - 3_600_000)))).toMatch(/jam yang lalu/);
        expect(lastUsedLabel(null)).toBe("Belum pernah");
    });
});
