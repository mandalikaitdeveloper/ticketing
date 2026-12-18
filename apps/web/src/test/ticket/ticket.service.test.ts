import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiClientError, apiFetch } from "@/lib/api";
import * as tickets from "@/features/ticket/ticket.service";

vi.mock("@/lib/api", async (importOriginal) => ({
    ...await importOriginal<typeof import("@/lib/api")>(),
    apiFetch: vi.fn(),
}));
afterEach(() => vi.resetAllMocks());

const fields = { title: "VPN", description: "Terputus", type: "incident", category_id: "7fe500f9-e9fa-4e1a-8fa7-985bb6428df1" } as const;

describe("ticket service", () => {
    it("uses the locked S5 queue, proposal and action endpoints", async () => {
        const queue = { view: "assigned", page: 2, take: 20, priority: "high" } as const;
        const assignee_id = "7fe500f9-e9fa-4e1a-8fa7-985bb6428df1";
        const proposal = { priority: "high" } as const;
        const scheduledProposal = { priority: "high", start_at: "2026-12-20T09:00:00+07:00" } as const;
        const assign = { assignee_id, priority: "high", target_at: "2026-12-18T10:00:00+07:00", start_mode: "now", version: 3 } as const;
        const reassign = { assignee_id, version: 4 };
        const reject = { reason: "Permintaan sudah dipenuhi", version: 5 };
        const changeType = { type: "service", category_id: fields.category_id, version: 6 } as const;
        const changePriority = { priority: "low", version: 7 } as const;
        await tickets.assignments(queue);
        await tickets.targetSuggestion(42, proposal);
        await tickets.targetSuggestion(42, scheduledProposal);
        await tickets.assign(42, assign);
        await tickets.reassign(42, reassign);
        await tickets.reject(42, reject);
        await tickets.changeType(42, changeType);
        await tickets.changePriority(42, changePriority);

        expect(vi.mocked(apiFetch).mock.calls).toEqual([
            ["/tickets/assignments", { searchParams: queue }],
            ["/tickets/42/target-suggestion", { searchParams: proposal }],
            ["/tickets/42/target-suggestion", { searchParams: scheduledProposal }],
            ["/tickets/42/assign", { method: "POST", json: assign }],
            ["/tickets/42/reassign", { method: "POST", json: reassign }],
            ["/tickets/42/reject", { method: "POST", json: reject }],
            ["/tickets/42/change-type", { method: "POST", json: changeType }],
            ["/tickets/42/change-priority", { method: "POST", json: changePriority }],
        ]);
    });

    it("forwards helper_ids on assign, reassign and change-priority (AC93, AC98, AC99)", async () => {
        const assignee_id = "7fe500f9-e9fa-4e1a-8fa7-985bb6428df1";
        const helper_ids = ["11111111-1111-4111-8111-111111111111", "22222222-2222-4222-8222-222222222222"];
        const assign = { assignee_id, priority: "high", target_at: "2026-12-18T10:00:00+07:00", start_mode: "now", helper_ids, version: 3 } as const;
        const reassign = { assignee_id, helper_ids, version: 4 };
        const changePriority = { helper_ids: [], version: 5 };
        await tickets.assign(42, assign);
        await tickets.reassign(42, reassign);
        await tickets.changePriority(42, changePriority);

        expect(vi.mocked(apiFetch).mock.calls).toEqual([
            ["/tickets/42/assign", { method: "POST", json: assign }],
            ["/tickets/42/reassign", { method: "POST", json: reassign }],
            ["/tickets/42/change-priority", { method: "POST", json: changePriority }],
        ]);
    });

    it("uses the seven S2 endpoints and sends the locked request shapes", async () => {
        const query = { search: "TKT-42", page: 2, take: 20 };
        const history = { page: 1, take: 20 };
        const create = { ...fields, idempotency_key: "c7ffc8ad-56ce-4f2e-910a-6bccf3e269a2" };
        const edit = { ...fields, version: 2 };
        await tickets.list(query);
        await tickets.categories();
        await tickets.detail(42);
        await tickets.changes(42, history);
        await tickets.create(create, []);
        await tickets.edit(42, edit);
        await tickets.cancel(42, { version: 3 });

        const calls = vi.mocked(apiFetch).mock.calls;
        expect(calls.filter((_call, index) => index !== 4)).toEqual([
            ["/tickets", { searchParams: query }],
            ["/tickets/categories"],
            ["/tickets/42"],
            ["/tickets/42/changes", { searchParams: history }],
            ["/tickets/42", { method: "PATCH", json: edit }],
            ["/tickets/42/cancel", { method: "POST", json: { version: 3 } }],
        ]);
        expect(calls[4]?.[0]).toBe("/tickets");
        expect(calls[4]?.[1]?.method).toBe("POST");
        expect(Object.fromEntries(calls[4]?.[1]?.formData?.entries() ?? [])).toEqual(create);
    });

    it.each([409, 422])("preserves API errors (%i)", async (status) => {
        const error = new ApiClientError(status, "Request failed");
        vi.mocked(apiFetch).mockRejectedValueOnce(error);
        await expect(tickets.edit(42, { ...fields, version: 2 })).rejects.toBe(error);
    });
});
