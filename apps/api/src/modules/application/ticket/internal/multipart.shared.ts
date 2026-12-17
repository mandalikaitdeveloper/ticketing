import { TICKET_ATTACHMENT_MAX_FILES } from "@ticketing/shared/ticket/ticket.schema";
import type { Context } from "hono";
import { ValidationError } from "../../../../lib/errors.js";
import type { UploadedFile } from "./attachment.shared.js";

/**
 * Read the `multipart/form-data` body of a create or a reply (flow.md → Post, step 1; `file-upload` skill §2).
 * `validate(...)` has no multipart target, so a controller calls this and then parses the text parts with the strict
 * shared schema. Rules: a text part appears once; the part `files` holds only files; no file hides under another name;
 * at most 3 files. Any other shape gives 422 with the part in `details`. `bodyLimit` on the route already stopped the read at 16 MiB.
 */

const bodyIssue = (path: string[], message: string) => new ValidationError("Validasi gagal", [{ code: "custom", path, message }]);

export type MultipartRequest = { fields: Record<string, string>; files: UploadedFile[] };

export async function readMultipart(c: Context): Promise<MultipartRequest> {
    const parsed = await c.req.parseBody({ all: true }).catch(() => {
        throw bodyIssue(["body"], "Isi permintaan tidak valid");
    });
    // No prototype: a part named `__proto__` is a plain key that the strict schema refuses.
    const fields: Record<string, string> = Object.create(null) as Record<string, string>;
    const rawFiles: File[] = [];

    for (const [name, value] of Object.entries(parsed)) {
        if (name === "files") {
            for (const item of Array.isArray(value) ? value : [value]) {
                if (!(item instanceof File)) throw bodyIssue(["files"], "Bagian files harus berisi file");
                rawFiles.push(item);
            }
        } else if (typeof value === "string") {
            fields[name] = value;
        } else {
            // A repeated text part is an array, and a file under another name is a File. Both are refused.
            throw bodyIssue([name], "Bagian harus berupa teks dan hanya satu");
        }
    }
    if (rawFiles.length > TICKET_ATTACHMENT_MAX_FILES) throw bodyIssue(["files"], `Maksimal ${TICKET_ATTACHMENT_MAX_FILES} file`);

    // The body is in memory already (`parseBody` buffers it), so reading each file adds no network wait.
    const files = await Promise.all(rawFiles.map(async (file) => ({ name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) })));
    return { fields, files };
}
