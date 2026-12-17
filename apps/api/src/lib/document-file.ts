import type { TicketAttachmentKindDTO } from "@ticketing/shared/enums";
import { TICKET_ATTACHMENT_KIND_MAP } from "@ticketing/shared/ticket/ticket.schema";

/**
 * File checks for uploads (ADR 0014, BR13, BR17, A10). Business-agnostic: bytes in, kind and clean name out.
 * The kind comes from the bytes. The declared type is never read. The extension of the name must match the kind (BR13, AB3, AC67).
 */

export type DocumentKind = TicketAttachmentKindDTO;

/** Every object of an attachment lives under this prefix. The cleanup sweep lists it (flow.md → Cleanup job). */
export const ATTACHMENT_KEY_PREFIX = "ticket-attachments/";

const startsWith = (bytes: Uint8Array, signature: readonly number[]): boolean =>
    bytes.byteLength >= signature.length && signature.every((value, index) => bytes[index] === value);

const PDF_SIGNATURE = [0x25, 0x50, 0x44, 0x46, 0x2d]; // %PDF-
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const JPEG_SIGNATURE = [0xff, 0xd8, 0xff];

/** TXT: valid UTF-8 with no NUL byte and at least one byte (A10). `fatal` makes the decoder throw on a bad sequence. */
function isUtf8Text(bytes: Uint8Array): boolean {
    if (bytes.byteLength === 0 || bytes.includes(0)) return false;
    try {
        new TextDecoder("utf-8", { fatal: true }).decode(bytes);
        return true;
    } catch {
        return false;
    }
}

/** The kind of the bytes, or `null` when they are none of PDF, PNG, JPEG, or UTF-8 text. */
export function detectDocumentKind(bytes: Uint8Array): DocumentKind | null {
    if (startsWith(bytes, PDF_SIGNATURE)) return "pdf";
    if (startsWith(bytes, PNG_SIGNATURE)) return "png";
    if (startsWith(bytes, JPEG_SIGNATURE)) return "jpg";
    return isUtf8Text(bytes) ? "txt" : null;
}

const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f]/g;
const MAX_NAME_CHARACTERS = 255;

/**
 * The name that is stored and shown as text (BR17, BR22). It drops control characters (CR, LF, NUL), every path part
 * (all text up to the last `/` or `\`), and the spaces at both ends, then cuts to 255 characters and keeps the extension.
 * An empty result becomes `lampiran` plus the extension of the kind. Markup stays as it is: the web shows text.
 */
export function cleanFileName(name: string, kind: DocumentKind): string {
    const base = baseFileName(name);
    return base === "" ? `lampiran.${TICKET_ATTACHMENT_KIND_MAP[kind].extension}` : base;
}

/**
 * The cleaned name before the kind is known: no control characters, no path part, trimmed, at most 255 characters, extension kept.
 * It can be empty. The request hash uses it, because the hash is made before the content check.
 */
export function baseFileName(name: string): string {
    const lastPart = name.replace(CONTROL_CHARACTERS, "").split(/[/\\]/).pop() ?? "";
    const trimmed = lastPart.trim();
    if (trimmed === "." || trimmed === "..") return "";
    return cutKeepingExtension(trimmed);
}

/** The dot plus the extension: a longer tail is no extension, so the cut ignores it. */
const MAX_EXTENSION_CHARACTERS = 10;

/**
 * Cuts a name to 255 characters and keeps the extension (BR17): the text before the last dot is shortened.
 * It cuts by code point, so a surrogate pair is never split. The column counts code points.
 */
function cutKeepingExtension(name: string): string {
    const points = Array.from(name);
    if (points.length <= MAX_NAME_CHARACTERS) return name;
    const dot = points.lastIndexOf(".");
    const extensionLength = points.length - dot;
    if (dot < 1 || extensionLength > MAX_EXTENSION_CHARACTERS) return points.slice(0, MAX_NAME_CHARACTERS).join("");
    return [...points.slice(0, MAX_NAME_CHARACTERS - extensionLength), ...points.slice(dot)].join("");
}

export type DocumentFileCheck =
    | { ok: true; kind: DocumentKind; size: number; name: string }
    | { ok: false; reason: "empty" | "too_large" | "kind" };

/** The extensions of the name that match each kind (BR13). `.jpeg` is local here: the contract holds one extension per kind. */
const EXTENSIONS_OF_KIND: Record<DocumentKind, readonly string[]> = {
    pdf: ["pdf"],
    jpg: ["jpg", "jpeg"],
    png: ["png"],
    txt: ["txt"],
};

/** True when the lower-case text after the last dot of the base name is an extension of the kind. No dot or an empty name gives false. */
function hasMatchingExtension(declaredName: string, kind: DocumentKind): boolean {
    const base = baseFileName(declaredName);
    const dot = base.lastIndexOf(".");
    if (dot < 0) return false;
    return EXTENSIONS_OF_KIND[kind].includes(base.slice(dot + 1).toLowerCase());
}

/** Order: empty, size, the content, then the extension. The caller maps the reason to 422 or 413 and names the file index. */
export function checkDocumentFile(bytes: Uint8Array, declaredName: string, maxBytes: number): DocumentFileCheck {
    if (bytes.byteLength === 0) return { ok: false, reason: "empty" };
    if (bytes.byteLength > maxBytes) return { ok: false, reason: "too_large" };
    const kind = detectDocumentKind(bytes);
    if (kind === null || !hasMatchingExtension(declaredName, kind)) return { ok: false, reason: "kind" };
    return { ok: true, kind, size: bytes.byteLength, name: cleanFileName(declaredName, kind) };
}

/** `ticket-attachments/<uuid>.<extension of the kind>`. The key never holds the name of the file (BR17). */
export function generateObjectKey(kind: DocumentKind): string {
    return `${ATTACHMENT_KEY_PREFIX}${crypto.randomUUID()}.${TICKET_ATTACHMENT_KIND_MAP[kind].extension}`;
}
