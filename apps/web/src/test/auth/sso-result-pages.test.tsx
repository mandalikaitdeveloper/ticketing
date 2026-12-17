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

  it("does not render an unknown reason value", () => {
    render(<SsoErrorPage reason="<b>hack</b>" />);

    expect(screen.queryByText(/hack/)).toBeNull();
  });

  it("sends the browser to the SSO login when the user clicks 'Coba lagi'", () => {
    const assign = vi.fn();
    vi.stubGlobal("location", { assign });
    render(<SsoErrorPage reason="invalid_request" />);

    fireEvent.click(screen.getByRole("button", { name: "Coba lagi" }));

    expect(assign.mock.calls).toEqual([[SSO_LOGIN]]);
  });
});

describe("SignedOutPage", () => {
  it("shows the signed-out message", () => {
    render(<SignedOutPage />);

    expect(screen.getByRole("heading", { level: 1, name: "Anda sudah keluar" })).toBeTruthy();
    expect(screen.getByText("Sesi Ticketing dan ERP Anda sudah berakhir.")).toBeTruthy();
  });

  it("sends the browser to the SSO login when the user clicks 'Masuk lagi' (AC25)", () => {
    const assign = vi.fn();
    vi.stubGlobal("location", { assign });
    render(<SignedOutPage />);

    fireEvent.click(screen.getByRole("button", { name: "Masuk lagi" }));

    expect(assign.mock.calls).toEqual([[SSO_LOGIN]]);
  });
});
