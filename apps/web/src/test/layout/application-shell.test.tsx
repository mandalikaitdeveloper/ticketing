// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import { Provider, createStore } from "jotai";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { currentUserAtom, endingSessionAtom } from "@/features/auth/auth.store";
import { jotaiStore } from "@/lib/store";
import { PERMISSIONS } from "@/shared/permissions";
import { makeSession } from "@/test/auth/session.fixture";

vi.mock("@tanstack/react-router", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@tanstack/react-router")>()),
  Outlet: () => <div data-testid="outlet" />,
}));
vi.mock("@/components/layout/sidebar", () => ({ Sidebar: () => <nav aria-label="Sidebar" /> }));
vi.mock("@/components/layout/topbar", () => ({ Topbar: () => <header aria-label="Topbar" /> }));
vi.mock("@/components/layout/menu-search", () => ({
  MenuSearch: ({ children }: { children: (onSearch: () => void) => ReactNode }) => <>{children(() => undefined)}</>,
}));
vi.mock("@/features/auth/use.auth", () => ({
  useActionAuth: () => ({ logout: { mutate: vi.fn(), isPending: false, isSuccess: false } }),
}));

import { Route } from "@/app/(application)/route";

afterEach(cleanup);

function renderShell(session: ReturnType<typeof makeSession>) {
  const store = createStore();
  store.set(currentUserAtom, session);
  const Shell = Route.options.component as () => ReactNode;
  render(
    <Provider store={store}>
      <Shell />
    </Provider>,
  );
  return store;
}

// ui.md → Akses Ditolak page (BR12, AC17).
describe("(application) shell gate", () => {
  it("hides the shell during logout and restores the same content on failure", () => {
    const store = renderShell(makeSession({ permissions: [PERMISSIONS.ticketing.holidayRead] }));
    const outlet = screen.getByTestId("outlet");

    act(() => store.set(endingSessionAtom, true));
    expect(screen.getByRole("status").textContent).toContain("Kembali ke halaman masuk");
    expect(screen.queryByRole("navigation")).toBeNull();

    act(() => store.set(endingSessionAtom, false));
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.getByRole("navigation", { name: "Sidebar" })).toBeTruthy();
    expect(screen.getByTestId("outlet")).toBe(outlet);
  });

  it("reloads the page when the browser restores it from the back-forward cache during logout", () => {
    const reload = vi.fn();
    vi.stubGlobal("location", { ...window.location, reload });
    renderShell(makeSession({ permissions: [PERMISSIONS.ticketing.holidayRead] }));
    jotaiStore.set(endingSessionAtom, true);

    const event = new Event("pageshow");
    Object.defineProperty(event, "persisted", { value: true });
    act(() => void window.dispatchEvent(event));

    expect(reload).toHaveBeenCalledTimes(1);
    jotaiStore.set(endingSessionAtom, false);
    vi.unstubAllGlobals();
  });

  it("shows Akses Ditolak, without the sidebar, for a session with no Ticketing key", () => {
    renderShell(makeSession({ permissions: [] }));
    expect(screen.getByRole("heading", { name: "Akses Ditolak" })).toBeTruthy();
    expect(screen.queryByRole("navigation", { name: "Sidebar" })).toBeNull();
    expect(screen.queryByTestId("outlet")).toBeNull();
  });

  it("shows the shell for a session with one Ticketing key", () => {
    renderShell(makeSession({ permissions: [PERMISSIONS.ticketing.holidayRead] }));
    expect(screen.queryByRole("heading", { name: "Akses Ditolak" })).toBeNull();
    expect(screen.getByTestId("outlet")).toBeTruthy();
  });

  it("shows the shell for an is_system session without a key", () => {
    renderShell(makeSession({ is_system: true, permissions: [] }));
    expect(screen.queryByRole("heading", { name: "Akses Ditolak" })).toBeNull();
    expect(screen.getByTestId("outlet")).toBeTruthy();
  });
});
