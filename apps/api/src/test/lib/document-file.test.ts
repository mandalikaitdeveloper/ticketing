import { describe, expect, test } from "bun:test";
import { TICKET_ATTACHMENT_MAX_BYTES } from "@ticketing/shared/ticket/ticket.schema";
import { ATTACHMENT_KEY_PREFIX, checkDocumentFile, cleanFileName, detectDocumentKind, generateObjectKey } from "../../lib/document-file.js";

const bytes = (...values: number[]) => new Uint8Array(values);
const text = (value: string) => new TextEncoder().encode(value);
const withTail = (head: number[], size = 64) => {
    const data = new Uint8Array(size);
    data.set(head);
    return data;
};

const PDF = withTail([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37]); // %PDF-1.7
const PNG = withTail([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const JPEG = withTail([0xff, 0xd8, 0xff, 0xe0]);
// A real GIF header: the logical screen size holds NUL bytes, so the bytes are no UTF-8 text.
const GIF = new Uint8Array([...text("GIF89a"), 0x01, 0x00, 0x01, 0x00, 0x80, 0x00, 0x00]);
const EXE = withTail([0x4d, 0x5a, 0x90, 0x00]); // MZ
const DOCX = withTail([0x50, 0x4b, 0x03, 0x04]); // PK zip

describe("detectDocumentKind (BR13, AC24, AB3)", () => {
    test("reads PDF, PNG, and JPEG by signature", () => {
        expect(detectDocumentKind(PDF)).toBe("pdf");
        expect(detectDocumentKind(PNG)).toBe("png");
        expect(detectDocumentKind(JPEG)).toBe("jpg");
    });

    test("reads a TXT file only when it is valid UTF-8 with no NUL byte (A10)", () => {
        expect(detectDocumentKind(text("baris satu\nbaris dua — é"))).toBe("txt");
        expect(detectDocumentKind(new Uint8Array([0xef, 0xbb, 0xbf, ...text("dengan BOM")]))).toBe("txt");
    });

    test("refuses the bytes of an .exe, a GIF, and a DOCX, whatever their names say", () => {
        expect(detectDocumentKind(EXE)).toBeNull();
        expect(detectDocumentKind(GIF)).toBeNull();
        expect(detectDocumentKind(DOCX)).toBeNull();
    });

    test("refuses a script that has a NUL byte", () => {
        expect(detectDocumentKind(bytes(...text("#!/bin/sh\n"), 0, ...text("rm -rf /")))).toBeNull();
    });

    test("refuses invalid UTF-8 and UTF-16 text", () => {
        expect(detectDocumentKind(bytes(0xc3, 0x28))).toBeNull();
        expect(detectDocumentKind(bytes(0xff, 0xfe, 0x68, 0x00, 0x69, 0x00))).toBeNull();
    });

    test("reads HTML inside a UTF-8 text file as txt (AC58): the type served is text/plain, never text/html", () => {
        expect(detectDocumentKind(text("<html><script>alert(1)</script></html>"))).toBe("txt");
    });

    test("a PNG named report.pdf is refused: the extension must match the content (AB3, AC67)", () => {
        expect(checkDocumentFile(PNG, "report.pdf", TICKET_ATTACHMENT_MAX_BYTES)).toEqual({ ok: false, reason: "kind" });
    });

    test("an empty file has no kind", () => {
        expect(detectDocumentKind(new Uint8Array())).toBeNull();
    });
});

describe("checkDocumentFile (AC24, AC26, AC27)", () => {
    test("an empty file is refused first (AC27)", () => {
        expect(checkDocumentFile(new Uint8Array(), "log.txt", TICKET_ATTACHMENT_MAX_BYTES)).toEqual({ ok: false, reason: "empty" });
    });

    test("the size limit is a parameter: the limit passes, one more byte gives a size error (AC26)", () => {
        const atLimit = new Uint8Array(TICKET_ATTACHMENT_MAX_BYTES).fill(0x61); // "a" repeated: valid TXT
        const over = new Uint8Array(TICKET_ATTACHMENT_MAX_BYTES + 1).fill(0x61);

        expect(checkDocumentFile(atLimit, "big.txt", TICKET_ATTACHMENT_MAX_BYTES)).toMatchObject({ ok: true, kind: "txt", size: TICKET_ATTACHMENT_MAX_BYTES });
        expect(checkDocumentFile(over, "big.txt", TICKET_ATTACHMENT_MAX_BYTES)).toEqual({ ok: false, reason: "too_large" });
        expect(checkDocumentFile(new Uint8Array(11).fill(0x61), "x.txt", 10)).toEqual({ ok: false, reason: "too_large" });
    });

    test("the size check comes before the content check", () => {
        expect(checkDocumentFile(new Uint8Array(20).fill(0), "x.bin", 10)).toEqual({ ok: false, reason: "too_large" });
    });

    test("a refused kind gives the reason kind, for virus.pdf with the bytes of an .exe (AC24)", () => {
        expect(checkDocumentFile(EXE, "virus.pdf", TICKET_ATTACHMENT_MAX_BYTES)).toEqual({ ok: false, reason: "kind" });
    });

    test("an accepted file returns the kind, the size, and the cleaned name", () => {
        expect(checkDocumentFile(PDF, "C:\\docs\\scan.pdf", TICKET_ATTACHMENT_MAX_BYTES)).toEqual({ ok: true, kind: "pdf", size: PDF.byteLength, name: "scan.pdf" });
    });
});

describe("checkDocumentFile: the extension of the name (BR13, AC67)", () => {
    const check = (data: Uint8Array, name: string) => checkDocumentFile(data, name, TICKET_ATTACHMENT_MAX_BYTES);

    test("refuses an extension that is not in the allowlist, and a name with no extension", () => {
        expect(check(text("<html></html>"), "laporan.html")).toEqual({ ok: false, reason: "kind" });
        expect(check(text("catatan"), "catatan")).toEqual({ ok: false, reason: "kind" });
        expect(check(text("catatan"), "catatan.")).toEqual({ ok: false, reason: "kind" });
    });

    test("refuses an empty, dot, or path-only name, even with valid content", () => {
        for (const name of ["", "   ", ".", "..", "../", "a/b/", "\r\n"]) {
            expect(check(text("catatan"), name)).toEqual({ ok: false, reason: "kind" });
        }
    });

    test("accepts the extension of the kind in any case, and .jpeg for JPEG", () => {
        expect(check(PDF, "scan.PDF")).toMatchObject({ ok: true, kind: "pdf", name: "scan.PDF" });
        expect(check(JPEG, "foto.jpg")).toMatchObject({ ok: true, kind: "jpg" });
        expect(check(JPEG, "foto.JPEG")).toMatchObject({ ok: true, kind: "jpg" });
        expect(check(PNG, "foto.png")).toMatchObject({ ok: true, kind: "png" });
        expect(check(text("log"), "log.txt")).toMatchObject({ ok: true, kind: "txt" });
    });

    test("refuses an extension of another kind than the content", () => {
        expect(check(PDF, "a.png")).toEqual({ ok: false, reason: "kind" });
        expect(check(JPEG, "a.png")).toEqual({ ok: false, reason: "kind" });
        expect(check(text("log"), "a.pdf")).toEqual({ ok: false, reason: "kind" });
    });

    test("only the last extension counts: a.pdf.txt with text is TXT", () => {
        expect(check(text("log"), "a.pdf.txt")).toMatchObject({ ok: true, kind: "txt" });
        expect(check(PDF, "a.pdf.txt")).toEqual({ ok: false, reason: "kind" });
    });

    test("reads the extension of the base name, not of a path part", () => {
        expect(check(text("log"), "dir.txt/catatan")).toEqual({ ok: false, reason: "kind" });
        expect(check(PDF, "C:\\docs\\scan.pdf")).toMatchObject({ ok: true, kind: "pdf", name: "scan.pdf" });
    });
});

describe("checkDocumentFile: a name longer than 255 characters (BR17, Q2)", () => {
    const check = (data: Uint8Array, name: string) => checkDocumentFile(data, name, TICKET_ATTACHMENT_MAX_BYTES);
    const longName = (length: number, extension: string) => `${"a".repeat(length - extension.length)}${extension}`;

    test.each([255, 256, 300, 5000])("a valid PDF named with %i characters is accepted, cut to at most 255, and keeps .pdf", (length) => {
        const result = check(PDF, longName(length, ".pdf"));

        expect(result).toMatchObject({ ok: true, kind: "pdf" });
        if (!result.ok) return;
        expect(Array.from(result.name)).toHaveLength(Math.min(length, 255));
        expect(result.name.endsWith(".pdf")).toBe(true);
    });

    test("keeps the extension in its own case, and .jpeg for JPEG", () => {
        expect(check(PDF, longName(256, ".PDF"))).toMatchObject({ ok: true, name: expect.stringMatching(/^a+\.PDF$/) });
        expect(check(JPEG, longName(400, ".jpeg"))).toMatchObject({ ok: true, name: expect.stringMatching(/^a+\.jpeg$/) });
    });

    test("cuts by code point: an emoji at the cut is never split", () => {
        const result = check(PDF, `${"😀".repeat(300)}.pdf`);

        expect(result).toMatchObject({ ok: true });
        if (!result.ok) return;
        expect(Array.from(result.name)).toHaveLength(255);
        expect(result.name).toBe(`${"😀".repeat(251)}.pdf`);
    });

    test("still refuses a long name with a wrong extension or none", () => {
        expect(check(PDF, longName(300, ".png"))).toEqual({ ok: false, reason: "kind" });
        expect(check(PDF, "a".repeat(300))).toEqual({ ok: false, reason: "kind" });
        expect(check(text("log"), longName(300, ".pdf"))).toEqual({ ok: false, reason: "kind" });
    });
});

describe("cleanFileName (AC32, AC40, AB8, BR17)", () => {
    test("drops every path part (all text up to the last / or \\)", () => {
        expect(cleanFileName("../../etc/passwd.png", "png")).toBe("passwd.png");
        expect(cleanFileName("C:\\Users\\rina\\foto.jpg", "jpg")).toBe("foto.jpg");
        expect(cleanFileName("a/b\\c/d.pdf", "pdf")).toBe("d.pdf");
    });

    test("drops control characters and the spaces at both ends", () => {
        expect(cleanFileName("  fo\r\nto\u0000.png \t", "png")).toBe("foto.png");
    });

    test("keeps at most 255 characters", () => {
        const long = `${"a".repeat(300)}.png`;

        expect(Array.from(cleanFileName(long, "png")).length).toBe(255);
    });

    test("an empty result becomes lampiran plus the extension", () => {
        expect(cleanFileName("", "pdf")).toBe("lampiran.pdf");
        expect(cleanFileName("   ", "txt")).toBe("lampiran.txt");
        expect(cleanFileName("../", "png")).toBe("lampiran.png");
        expect(cleanFileName("\r\n", "jpg")).toBe("lampiran.jpg");
    });

    test("keeps markup as plain text: the web shows it as text (AC40)", () => {
        expect(cleanFileName("<img src=x onerror=alert(1)>.png", "png")).toBe("<img src=x onerror=alert(1)>.png");
    });
});

describe("generateObjectKey (BR17, AC32)", () => {
    test("is ticket-attachments/<uuid>.<extension of the kind> and never holds the name", () => {
        const key = generateObjectKey("jpg");

        expect(key.startsWith(ATTACHMENT_KEY_PREFIX)).toBe(true);
        expect(key).toMatch(/^ticket-attachments\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$/);
    });

    test("uses the extension of each kind and a new random part each time", () => {
        expect(generateObjectKey("pdf")).toEndWith(".pdf");
        expect(generateObjectKey("png")).toEndWith(".png");
        expect(generateObjectKey("txt")).toEndWith(".txt");
        expect(generateObjectKey("png")).not.toBe(generateObjectKey("png"));
    });
});
