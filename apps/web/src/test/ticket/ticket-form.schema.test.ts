import { describe, expect, it } from "vitest";
import { TicketFieldsSchema } from "@/features/ticket/ticket-form.schema";

const fields = { title: " VPN ", type: "incident", category_id: "7fe500f9-e9fa-4e1a-8fa7-985bb6428df1", description: " Terputus " };

describe("ticket form fields", () => {
    it("trims text and returns the four editable fields from the shared contract", () => {
        expect(TicketFieldsSchema.parse(fields)).toEqual({ ...fields, title: "VPN", description: "Terputus" });
    });
    it("rejects blank titles, unknown fields, and descriptions above the shared limit", () => {
        expect(TicketFieldsSchema.safeParse({ ...fields, title: " " }).success).toBe(false);
        expect(TicketFieldsSchema.safeParse({ ...fields, status: "new" }).success).toBe(false);
        expect(TicketFieldsSchema.safeParse({ ...fields, description: "a".repeat(4001) }).success).toBe(false);
    });
});
