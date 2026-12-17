import { afterEach, describe, expect, it, vi } from "vitest";
import { apiFetch } from "@/lib/api";
import { issueLink, list, post, remove, removeAttachment } from "@/features/ticket/reply/reply.service";
import { safeAttachmentUrl } from "@/features/ticket/reply/open-attachment";

vi.mock("@/lib/api", async (importOriginal) => ({
    ...await importOriginal<typeof import("@/lib/api")>(),
    apiFetch: vi.fn(),
}));
afterEach(() => vi.resetAllMocks());

describe("S3 API client", () => {
    it("sends form parts for replies, only a version for deletion, and no body for a link", async () => {
        const id = "file/id";
        const file = new File(["x"], "log.txt", { type: "text/plain" });
        const idempotency_key = "7fe500f9-e9fa-4e1a-8fa7-985bb6428df1";
        const query = { page: 2, take: 20 };
        await list(12, query);
        await post(12, { body: " Koneksi kembali normal. ", version: 3, idempotency_key }, [file]);
        await remove(12, id, { version: 4 });
        await removeAttachment(12, id, { version: 5 });
        await issueLink(12, id);

        const calls = vi.mocked(apiFetch).mock.calls;
        expect(calls[0]).toEqual(["/tickets/12/replies", { searchParams: query }]);
        expect(calls[1]?.[0]).toBe("/tickets/12/replies");
        expect(calls[1]?.[1]?.method).toBe("POST");
        expect(Object.fromEntries(calls[1]?.[1]?.formData?.entries() ?? [])).toEqual({
            body: "Koneksi kembali normal.", version: "3", idempotency_key, files: file,
        });
        expect(calls.slice(2)).toEqual([
            ["/tickets/12/replies/file%2Fid", { method: "DELETE", json: { version: 4 } }],
            ["/tickets/12/attachments/file%2Fid", { method: "DELETE", json: { version: 5 } }],
            ["/tickets/12/attachments/file%2Fid/links", { method: "POST" }],
        ]);
    });

    it("accepts secure links and rejects insecure links in an HTTPS session", () => {
        expect(safeAttachmentUrl("https://files.example.test/log.txt", "https:")).toBe("https://files.example.test/log.txt");
        expect(() => safeAttachmentUrl("http://files.example.test/log.txt", "https:")).toThrow();
        expect(() => safeAttachmentUrl("https://name:secret@files.example.test/log.txt", "https:")).toThrow();
        expect(() => safeAttachmentUrl("files.example.test/log.txt", "https:")).toThrow();
    });
});
