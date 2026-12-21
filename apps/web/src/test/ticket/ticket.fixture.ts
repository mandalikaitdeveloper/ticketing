import { createStore } from "jotai";
import { currentUserAtom } from "@/features/auth/auth.store";
import { PERMISSIONS } from "@/shared/permissions";
import { makeSession } from "@/test/auth/session.fixture";
import type { ResponseTicketDTO } from "@ticketing/shared/ticket/ticket.schema";
import { vi } from "vitest";

export const category = { id: "7fe500f9-e9fa-4e1a-8fa7-985bb6428df1", name: "Jaringan" };
export const createdAt = new Date("2026-12-16T03:00:00Z");

export function stubFormObservers() {
    vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
    Element.prototype.scrollIntoView = vi.fn();
}

export function makeTicket(overrides: Partial<ResponseTicketDTO> = {}): ResponseTicketDTO {
    return {
        number: 1087,
        title: "VPN gudang",
        description: "VPN terputus saat membuka ERP.",
        status: "new",
        type: "incident",
        category: { ...category, is_active: true },
        department: { slug: "gudang", display_name: null },
        requester: { id: "r1", name: "Rina" },
        assignee: null,
        helpers: [],
        viewer_relation: "requester",
        reject_reason: null,
        priority: null,
        target_at: null,
        planned_start_at: null,
        target_mark: null,
        first_responded_at: null,
        resolved_at: null,
        close_allowed_at: null,
        priority_drop_at: null,
        no_response_close_at: null,
        no_response_close_open: false,
        close_open: false,
        close_reason: null,
        solution: null,
        version: 1,
        allowed_actions: ["edit", "cancel"],
        type_category_locked: false,
        attachments: [],
        created_at: createdAt,
        updated_at: createdAt,
        ...overrides,
    };
}

export function assignmentStore(permissions: string[] = [
    PERMISSIONS.ticketing.ticketReadAll, PERMISSIONS.ticketing.ticketAssign, PERMISSIONS.ticketing.personRead,
]) {
    const store = createStore();
    store.set(currentUserAtom, makeSession({ permissions }));
    return store;
}
