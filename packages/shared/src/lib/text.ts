import { z } from "zod";

/**
 * Text-boundary checks for typed text in `@ticketing/shared` request schemas.
 *
 * Postgres refuses a NUL byte (U+0000) in a text column, so a NUL that reaches a write gives a 500.
 * Add `.check(noNul("<label>"))` to every free-text field of a request body and every text path param, so the answer is 422 on that field.
 * A query param needs no check: the `sanitizer` middleware of the API refuses a NUL there with 400 INVALID_INPUT.
 *
 * - `noNul`: refuses NUL only. Use it for text that may hold a newline or a tab (a description, a reply, a reason).
 * - `noControlCharacters`: refuses every control character (U+0000 to U+001F, U+007F). Use it for one-line names, where a newline
 *   could forge a line in the activity log (S26, L139, E04).
 */
const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f]/;
const CONTROL_CHARACTERS_GLOBAL = /[\u0000-\u001f\u007f]/g;

/** Remove every control character. For display text that comes from a trusted issuer (the ERP ID token), where a refusal would block a login. */
export const stripControlCharacters = (value: string): string => value.replace(CONTROL_CHARACTERS_GLOBAL, "");

export const noNul = (label: string) =>
  z.refine<string>((value) => !value.includes("\u0000"), { message: `${label} tidak boleh memuat karakter NUL.` });

export const noControlCharacters = (label: string) =>
  z.refine<string>((value) => !CONTROL_CHARACTERS.test(value), { message: `${label} tidak boleh memuat karakter kontrol.` });
