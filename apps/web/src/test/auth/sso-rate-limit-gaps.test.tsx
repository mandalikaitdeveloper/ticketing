/** @vitest-environment jsdom */
// Scope: this test proves the FE half of AC8. The rate limit answers 302 with no reason; the route search parser gives no reason and the page
// shows the generic text. A render through the full router fails in jsdom (the root route mounts devtools), so the test parses the search with
// the real `validateSearch` of the route and renders the real page. The 302 and Retry-After are backend-proven.
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Route } from "@/app/(auth)/auth/sso-error";
import { SsoErrorPage } from "@/features/auth/components/sso-error-page";

afterEach(cleanup);

// reason: validateSearch is typed as a union of schema and function; the route uses a Zod schema with parse.
const validateSearch = Route.options.validateSearch as unknown as { parse: (input: Record<string, unknown>) => { reason?: string } };

describe("auth SSO rate-limit page", () => {
  it("AC8: /auth/sso-error with no reason (rate-limited login or callback) shows the generic text", () => {
    // The API redirects to `${WEB_APP_URL}/auth/sso-error` with no query: the route reads no reason.
    const { reason } = validateSearch.parse({});
    expect(reason).toBeUndefined();

    render(<SsoErrorPage reason={reason} />);

    expect(screen.getByRole("heading", { level: 1, name: "Tidak bisa masuk ke Ticketing" })).toBeTruthy();
    expect(screen.getByText("Proses masuk tidak berhasil. Coba lagi.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Coba Lagi" })).toBeTruthy();
    expect(screen.queryByText(/ERP tidak dapat dihubungi|tidak punya akses|kedaluwarsa/)).toBeNull();
  });
});
