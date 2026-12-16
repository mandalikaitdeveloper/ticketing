import { describe, expect, it } from "vitest";
import { TICKET_ATTACHMENT_MAX_BYTES } from "@ticketing/shared/ticket/ticket.schema";
import { attachmentError, ticketMultipart } from "@/features/ticket/reply/attachment-files";

const pdf = new File(["PDF"], "catatan.pdf", { type: "application/pdf" });

describe("S3 attachment inputs", () => {
    it("accepts the MIME types a browser reports for a text file", () => {
        const text = new File(["ok"], "hasil.txt", { type: "text/plain" });
        const encodedText = new File(["ok"], "hasil.txt", { type: "text/plain; charset=utf-8" });
        expect(attachmentError([text, encodedText])).toBeNull();
    });

    it("accepts the supported formats and rejects empty, oversize, or mismatched files", () => {
        expect(attachmentError([pdf, new File(["ok"], "hasil.txt")])).toBeNull();
        expect(attachmentError([new File([], "kosong.txt")])).toMatch(/kosong/);
        expect(attachmentError([new File([new Uint8Array(TICKET_ATTACHMENT_MAX_BYTES + 1)], "besar.pdf", { type: "application/pdf" })])).toMatch(/5 MB/);
        expect(attachmentError([new File(["x"], "foto.png", { type: "text/plain" })])).toMatch(/PDF, JPG, PNG, atau TXT/);
        expect(attachmentError([pdf, pdf, pdf, pdf])).toMatch(/Maksimal 3 file/);
    });

    it("writes separate parts without a JSON authority field", () => {
        const data = ticketMultipart({ body: "Balasan", version: 8, idempotency_key: "retry-key" }, [pdf]);
        expect([...data.keys()]).toEqual(["body", "version", "idempotency_key", "files"]);
        expect(data.get("version")).toBe("8");
        expect(data.getAll("files")).toEqual([pdf]);
    });
});
