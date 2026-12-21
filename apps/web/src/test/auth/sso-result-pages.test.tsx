/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SignedOutPage } from "@/features/auth/components/signed-out-page";
import { SsoErrorPage } from "@/features/auth/components/sso-error-page";

const SSO_LOGIN = `${import.meta.env.VITE_API_URL ?? "http://localhost:4000"}/api/auth/sso/login`;

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("SsoErrorPage", () => {
  it.each([
    ["access_denied", "Akun Anda tidak punya akses ke Ticketing. Hubungi admin ERP."],
    ["invalid_request", "Permintaan masuk tidak valid atau sudah kedaluwarsa. Coba lagi."],
    ["provider_error", "ERP tidak dapat dihubungi. Coba lagi beberapa saat lagi."],
  ])("shows the text of reason %s (AC12, AC18)", (reason, text) => {
    render(<SsoErrorPage reason={reason} />);

    expect(screen.getByRole("heading", { level: 1, name: "Tidak bisa masuk ke Ticketing" })).toBeTruthy();
    expect(screen.getByText(text)).toBeTruthy();
  });

  it.each([["an unknown reason", "boom"], ["no reason", undefined]])(
    "shows the generic text for %s",
    (_name, reason) => {
      render(<SsoErrorPage reason={reason} />);

      expect(screen.getByText("Proses masuk tidak berhasil. Coba lagi.")).toBeTruthy();
    },
  );

  it("says that the automatic login stopped, not that ERP is down, for auto_login_stopped", () => {
    render(<SsoErrorPage reason="auto_login_stopped" />);

    expect(screen.getByText("Masuk otomatis dihentikan karena terlalu banyak percobaan. Klik Coba Lagi untuk masuk.")).toBeTruthy();
    expect(screen.queryByText(/ERP tidak dapat dihubungi/)).toBeNull();
    expect(screen.getByRole("button", { name: "Coba Lagi" })).toBeTruthy();
  });

  it("does not render an unknown reason value", () => {
    render(<SsoErrorPage reason="<b>hack</b>" />);

    expect(screen.queryByText(/hack/)).toBeNull();
  });

  it("warns that the ERP session can still be active and offers no login for logout_incomplete", () => {
    const assign = vi.fn();
    vi.stubGlobal("location", { assign });
    render(<SsoErrorPage reason="logout_incomplete" />);

    expect(screen.getByRole("heading", { level: 1, name: "Keluar belum selesai" })).toBeTruthy();
    expect(screen.getByText(/Sesi ERP Anda mungkin masih aktif/)).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
    expect(assign).not.toHaveBeenCalled();
  });

  it("sends the browser to the SSO login when the user clicks 'Coba Lagi'", () => {
    const assign = vi.fn();
    vi.stubGlobal("location", { assign });
    render(<SsoErrorPage reason="invalid_request" />);

    fireEvent.click(screen.getByRole("button", { name: "Coba Lagi" }));

    expect(assign.mock.calls).toEqual([[SSO_LOGIN]]);
  });
});

describe("SignedOutPage", () => {
  it("shows a spinner and replaces the callback with SSO login without a click (AC25)", () => {
    const replace = vi.fn();
    vi.stubGlobal("location", { replace });
    render(<SignedOutPage />);

    expect(screen.getByRole("status").textContent).toContain("Kembali ke halaman masuk");
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.queryByText("Anda sudah keluar")).toBeNull();
    expect(replace.mock.calls).toEqual([[SSO_LOGIN]]);
  });
});
