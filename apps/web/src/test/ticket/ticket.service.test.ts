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
