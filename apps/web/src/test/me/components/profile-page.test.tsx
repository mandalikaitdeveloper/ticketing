/** @vitest-environment jsdom */
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MeProfilePage } from "@/features/me/components";
import { makeSession } from "@/test/auth/session.fixture";

const state = vi.hoisted(() => ({
  result: { data: undefined, isLoading: false, isError: false } as {
    data: unknown;
    isLoading: boolean;
    isError: boolean;
  },
}));
vi.mock("@/features/me/use.me", () => ({ useMe: () => state.result }));
vi.mock("@/components/providers/page-title", () => ({ usePageTitle: () => undefined }));

beforeEach(() => {
  state.result = { data: makeSession(), isLoading: false, isError: false };
});
afterEach(cleanup);

describe("MeProfilePage", () => {
  it("shows name, email, division, and position, with one h1 (AC22)", () => {
    render(<MeProfilePage />);

    expect(screen.getByRole("heading", { level: 1, name: "Mika Aditya" })).toBeTruthy();
    expect(screen.getByText("mika@example.test")).toBeTruthy();
    expect(screen.getByText("Produksi")).toBeTruthy();
    expect(screen.getByText("Staff")).toBeTruthy();
  });

  it("points the ERP link at erp_profile_url, not at the ERP root", () => {
    state.result = { data: makeSession({ erp_profile_url: "https://erp.example/me", erp_web_url: "https://erp.example" }), isLoading: false, isError: false };
    render(<MeProfilePage />);

    expect(screen.getByRole("link", { name: "Kelola profil di ERP" }).getAttribute("href")).toBe("https://erp.example/me");
  });

  it("links to the ERP profile in a new tab with rel noopener noreferrer (AC22)", () => {
    render(<MeProfilePage />);

    const link = screen.getByRole("link", { name: "Kelola profil di ERP" });
    expect(link.getAttribute("href")).toBe("https://erp.example/me");
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toBe("noopener noreferrer");
  });

  it("has no edit control: no form field, no save or edit button (AC22)", () => {
    render(<MeProfilePage />);

    expect(screen.queryAllByRole("textbox")).toHaveLength(0);
    expect(screen.queryAllByRole("button")).toHaveLength(0);
    expect(screen.queryByText(/Simpan|Ubah|Edit|Ganti/)).toBeNull();
  });

  it("shows 'Akses sistem' only for an is_system session (AC16)", () => {
    state.result = { data: makeSession({ is_system: true }), isLoading: false, isError: false };
    const { unmount } = render(<MeProfilePage />);
    expect(screen.getByText("Akses sistem")).toBeTruthy();
    unmount();

    state.result = { data: makeSession({ is_system: false }), isLoading: false, isError: false };
    render(<MeProfilePage />);
    expect(screen.queryByText("Akses sistem")).toBeNull();
  });

  it("shows a dash for a missing division or position", () => {
    state.result = {
      data: makeSession({ division: null, position: null }),
      isLoading: false,
      isError: false,
    };
    render(<MeProfilePage />);

    const jabatan = screen.getByRole("region", { name: "Jabatan" });
    expect(within(jabatan).getAllByText("-")).toHaveLength(2);
  });

  it("renders no link when the ERP profile URL is not http(s) (FS03)", () => {
    state.result = {
      data: makeSession({ erp_profile_url: "javascript:alert(1)" }),
      isLoading: false,
      isError: false,
    };
    render(<MeProfilePage />);

    expect(screen.queryByRole("link")).toBeNull();
  });

  it("shows a skeleton while loading", () => {
    state.result = { data: undefined, isLoading: true, isError: false };
    const { container } = render(<MeProfilePage />);

    expect(container.querySelectorAll('[data-slot="skeleton"]').length).toBeGreaterThan(0);
    expect(screen.queryByRole("heading", { level: 1 })).toBeNull();
  });

  it("shows the error alert when the profile cannot load", () => {
    state.result = { data: undefined, isLoading: false, isError: true };
    render(<MeProfilePage />);

    expect(screen.getByRole("alert").textContent).toContain("Profil tidak bisa dimuat. Muat ulang halaman.");
  });
});
