import { bodyLimit } from "hono/body-limit";
import { PayloadTooLargeError } from "../../../../lib/errors.js";

/**
 * The body limits of the S3 routes (api.md → Limits, S06). `bodyLimit` stops a body that is too large while it streams,
 * before `validate` and before `parseBody`. The 5 MiB limit of one file and the count of 3 files are checked after the parse.
 */

/** A post holds 3 files of 5 MiB (15,728,640 bytes) and 1 MiB for the text and the multipart framing. */
export const MAX_UPLOAD_BYTES = 16 * 1024 * 1024;
export const limitUpload = bodyLimit({
    maxSize: MAX_UPLOAD_BYTES,
    onError: () => {
        throw new PayloadTooLargeError("Request body exceeds 16 MiB");
    },
});

/** The link route has no body: 1 KiB. */
export const MAX_LINK_BODY_BYTES = 1024;
export const limitLinkBody = bodyLimit({
    maxSize: MAX_LINK_BODY_BYTES,
    onError: () => {
        throw new PayloadTooLargeError("Request body exceeds 1 KiB");
    },
});
