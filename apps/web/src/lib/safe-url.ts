/** True when `value` parses as an absolute http(s) URL. Guards `href` and navigation targets that come from the API (FS03). */
export function isHttpUrl(value: string): boolean {
  try {
    const { protocol } = new URL(value);
    return protocol === "https:" || protocol === "http:";
  } catch {
    return false;
  }
}
