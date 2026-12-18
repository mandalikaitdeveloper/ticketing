import type { ResponseTicketWorklistItemDTO } from "@ticketing/shared/ticket/work/work.schema";
import { createdAt } from "../ticket.fixture";

export function makeWorklistItem(overrides: Partial<ResponseTicketWorklistItemDTO> = {}): ResponseTicketWorklistItemDTO {
    return {
        number: 12,
        title: "VPN gudang",
        status: "new",
        role: "pic",
        priority: "high",
        target_at: new Date("2026-12-18T11:00:00Z"),
        target_mark: null,
        requester: { name: "Rina" },
        department: { slug: "gudang", display_name: "Gudang" },
        version: 3,
        allowed_actions: ["start"],
        close_allowed_at: null,
        no_response_close_at: null,
        no_response_close_open: false,
        close_open: false,
        created_at: createdAt,
        updated_at: createdAt,
        ...overrides,
    };
}
