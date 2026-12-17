import { describe, expect, it } from "vitest";
import { TICKET_ATTACHMENT_MAX_BYTES } from "@ticketing/shared/ticket/ticket.schema";
import { attachmentError, ticketMultipart, uploadError } from "@/features/ticket/reply/attachment-files";
import { ApiClientError } from "@/lib/api";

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

    it("applies the limits at their exact edge", () => {
        const edge = new File([new Uint8Array(TICKET_ATTACHMENT_MAX_BYTES)], "pas.pdf", { type: "application/pdf" });
        expect(attachmentError([edge, pdf, pdf])).toBeNull();
        expect(attachmentError([])).toBeNull();
        expect(attachmentError([new File(["x"], "satu.txt", { type: "text/plain" })])).toBeNull();
    });

    it("matches the extension without case, accepts jpeg for jpg, and trusts the extension when the type is empty", () => {
        expect(attachmentError([new File(["x"], "FOTO.JPEG", { type: "image/jpeg" })])).toBeNull();
        expect(attachmentError([new File(["x"], "foto.jpg", { type: "image/jpeg" })])).toBeNull();
        expect(attachmentError([new File(["x"], "LAYAR.PNG")])).toBeNull();
        expect(attachmentError([new File(["x"], "tanpa-ekstensi", { type: "application/pdf" })])).toMatch(/bukan PDF, JPG, PNG, atau TXT/);
        expect(attachmentError([new File(["x"], "skrip.pdf.exe", { type: "application/pdf" })])).toMatch(/skrip.pdf.exe bukan/);
        expect(attachmentError([new File(["x"], "foto.jpg", { type: "image/png" })])).toMatch(/bukan PDF/);
    });

    it("reports the first bad file by name, after the count rule", () => {
        const bad = new File([], "kosong.txt");
        expect(attachmentError([pdf, bad, new File(["x"], "b.exe")])).toBe("kosong.txt kosong. Pilih file lain.");
        expect(attachmentError([pdf, pdf, pdf, bad])).toBe("Maksimal 3 file. Keluarkan satu file dulu.");
    });

    it("maps upload failures to a message, and to the field only for a rejected file", () => {
        const invalid = (path: unknown) => new ApiClientError(422, "Invalid", { details: [{ path, message: "x" }] });
        expect(uploadError(new TypeError("Network"), [pdf])).toEqual({ message: "Unggahan terputus. Isian dan file Anda masih ada. Coba kirim lagi." });
        expect(uploadError(new ApiClientError(413, "Large"), [pdf])).toEqual({ message: "Ukuran unggahan terlalu besar. Kurangi jumlah atau ukuran file." });
        expect(uploadError(new ApiClientError(502, "Bad gateway"), [pdf])).toEqual({ message: "File belum bisa disimpan. Coba kirim lagi." });
        expect(uploadError(invalid(["files", 0]), [pdf])).toEqual({ field: true, message: "File catatan.pdf tidak dapat diterima. Pilih file PDF, JPG, PNG, atau TXT." });
        expect(uploadError(invalid("files.0"), [pdf])).toMatchObject({ field: true, message: expect.stringContaining("catatan.pdf") });
        expect(uploadError(invalid(["files", 5]), [pdf])).toEqual({ field: true, message: "Lampiran tidak dapat diterima. Periksa jenis, jumlah, dan ukuran file." });
        expect(uploadError(invalid(["title"]), [pdf])).toBeUndefined();
        expect(uploadError(new ApiClientError(422, "Invalid"), [pdf])).toBeUndefined();
        expect(uploadError(new ApiClientError(500, "Server"), [pdf])).toBeUndefined();
        expect(uploadError(new Error("other"), [pdf])).toBeUndefined();
    });

    it("writes separate parts without a JSON authority field", () => {
        const data = ticketMultipart({ body: "Balasan", version: 8, idempotency_key: "retry-key" }, [pdf]);
        expect([...data.keys()]).toEqual(["body", "version", "idempotency_key", "files"]);
        expect(data.get("version")).toBe("8");
        expect(data.getAll("files")).toEqual([pdf]);
    });
});
