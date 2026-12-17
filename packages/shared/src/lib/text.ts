import { z } from "zod";

/**
 * Text-boundary checks for typed text in `@ticketing/shared` request schemas (L201, L202).
 *
 * Postgres refuses a NUL byte (U+0000) in a text column, so a NUL that reaches a write gives a 500. Other control characters
 * forge a line in the activity log (S26, L139, E04), hide text (U+0085, which draws nothing), or reverse the display order (bidi controls).
 * Add one of the two checks below to every free-text field of a request body and every text path param, so the answer is 422 on that field.
 * A query param needs no check: the `sanitizer` middleware of the API refuses a NUL there with 400 INVALID_INPUT.
 *
 * The forbidden set is defined once, here:
 * - C0 controls U+0000 to U+001F, DEL U+007F, and C1 controls U+0080 to U+009F;
 * - bidi controls U+200E, U+200F, U+202A to U+202E, and U+2066 to U+2069.
 *
 * - `noControlCharacters`: one-line field (an `<input>`): refuses the whole set.
 * - `noControlCharactersMultiline`: multi-line field (a `<textarea>`: description, reply, reason): refuses the set except tab (U+0009), LF, and CR.
 * - `stripControlCharacters`: removes the whole set. For display text from a trusted issuer (the ERP ID token), where a refusal would block a login.
 */
const BIDI_CONTROLS = "\\u200e\\u200f\\u202a-\\u202e\\u2066-\\u2069";
const DEL_AND_C1_CONTROLS = "\\u007f-\\u009f";
const ONE_LINE_FORBIDDEN = `[\\u0000-\\u001f${DEL_AND_C1_CONTROLS}${BIDI_CONTROLS}]`;
// The C0 range without tab (U+0009), LF (U+000A), and CR (U+000D).
const MULTI_LINE_FORBIDDEN = `[\\u0000-\\u0008\\u000b\\u000c\\u000e-\\u001f${DEL_AND_C1_CONTROLS}${BIDI_CONTROLS}]`;

const ONE_LINE = new RegExp(ONE_LINE_FORBIDDEN);
const ONE_LINE_GLOBAL = new RegExp(ONE_LINE_FORBIDDEN, "g");
const MULTI_LINE = new RegExp(MULTI_LINE_FORBIDDEN);

export const stripControlCharacters = (value: string): string => value.replace(ONE_LINE_GLOBAL, "");

export const noControlCharacters = (label: string) =>
  z.refine<string>((value) => !ONE_LINE.test(value), { message: `${label} tidak boleh memuat karakter kontrol.` });

export const noControlCharactersMultiline = (label: string) =>
  z.refine<string>((value) => !MULTI_LINE.test(value), { message: `${label} tidak boleh memuat karakter kontrol selain baris baru dan tab.` });
