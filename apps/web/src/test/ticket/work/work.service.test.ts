import { afterEach, describe, expect, it, vi } from "vitest";
import { apiFetch } from "@/lib/api";
import * as work from "@/features/ticket/work/work.service";

vi.mock("@/lib/api", async (importOriginal) => ({
    ...await importOriginal<typeof import("@/lib/api")>(),
    apiFetch: vi.fn(),
}));
afterEach(() => vi.resetAllMocks());

const idempotency_key = "7fe500f9-e9fa-4e1a-8fa7-985bb6428df1";
const parts = (call: unknown[] | undefined) => Object.fromEntries((call?.[1] as { formData?: FormData } | undefined)?.formData?.entries() ?? []);

describe("work API client (S6, S10)", () => {
    it("reads the worklist with the tab, search, filters, and paging as query params (AC1, AC5)", async () => {
        const query = { tab: "history", search: "TKT-12", status: "closed", priority: "high", page: 2, take: 20 } as const;
        await work.worklist(query);
        expect(vi.mocked(apiFetch).mock.calls).toEqual([["/tickets/worklist", { searchParams: query }]]);
    });

    it("sends only the version for start and close, and the reason with it for close without response (FS09)", async () => {
        await work.start(42, { version: 3 });
        await work.close(42, { version: 4 });
        await work.closeWithoutResponse(42, { reason: "Pemohon tidak menjawab", version: 5 });
        expect(vi.mocked(apiFetch).mock.calls).toEqual([
            ["/tickets/42/start", { method: "POST", json: { version: 3 } }],
            ["/tickets/42/close", { method: "POST", json: { version: 4 } }],
            ["/tickets/42/close-without-response", { method: "POST", json: { reason: "Pemohon tidak menjawab", version: 5 } }],
        ]);
    });

    it("posts the three text actions as multipart with body, version, key, and files (AC16, AC19, AC21)", async () => {
        const file = new File(["x"], "log.txt", { type: "text/plain" });
        await work.requestInfo(42, { body: " Versi Windows? ", version: 3, idempotency_key }, [file]);
        await work.resolve(42, { body: "Driver diperbarui.", version: 4, idempotency_key }, []);
        await work.reopen(42, { body: "Masih terputus.", version: 5, idempotency_key }, [file]);

        const calls = vi.mocked(apiFetch).mock.calls;
        expect(calls.map((call) => [call[0], call[1]?.method])).toEqual([
            ["/tickets/42/request-info", "POST"], ["/tickets/42/resolve", "POST"], ["/tickets/42/reopen", "POST"],
        ]);
        expect(parts(calls[0])).toEqual({ body: "Versi Windows?", version: "3", idempotency_key, files: file });
        expect(parts(calls[1])).toEqual({ body: "Driver diperbarui.", version: "4", idempotency_key });
        expect(parts(calls[2])).toEqual({ body: "Masih terputus.", version: "5", idempotency_key, files: file });
    });

    it("refuses a field that carries a status, actor, or time before any request (AB8, FS09)", () => {
        expect(() => work.resolve(42, { body: "ok", version: 1, idempotency_key, status: "closed" } as never, [])).toThrow();
        expect(apiFetch).not.toHaveBeenCalled();
    });
});
