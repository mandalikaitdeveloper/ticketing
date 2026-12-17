// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ mutate: vi.fn(), isPending: false, isSuccess: false }));
vi.mock("@/features/auth/use.auth", () => ({ useActionAuth: () => ({ logout: state }) }));

import { AccessDeniedPage } from "@/features/auth/components/access-denied-page";

beforeEach(() => {
  state.mutate = vi.fn();
  state.isPending = false;
  state.isSuccess = false;
});
afterEach(cleanup);

// ui.md → Akses Ditolak page (AC17).
describe("AccessDeniedPage", () => {
  it("tells the person to ask the ERP admin", () => {
    render(<AccessDeniedPage />);
    expect(screen.getByRole("heading", { name: "Akses Ditolak" })).toBeTruthy();
    expect(screen.getByText("Anda belum memiliki hak akses Ticketing. Hubungi admin ERP.")).toBeTruthy();
  });

  it("offers one action, Keluar, that ends the session", () => {
    render(<AccessDeniedPage />);
    expect(screen.getAllByRole("button")).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Keluar" }));
    expect(state.mutate).toHaveBeenCalledTimes(1);
  });

  it("is busy while the request runs", () => {
    state.isPending = true;
    render(<AccessDeniedPage />);
    expect((screen.getByRole("button", { name: "Keluar..." }) as HTMLButtonElement).disabled).toBe(true);
  });
});
