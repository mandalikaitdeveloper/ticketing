/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { createStore, Provider } from "jotai";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiClientError } from "@/lib/api";
import { accessTokenAtom, currentUserAtom, endingSessionAtom } from "@/features/auth/auth.store";
import * as authService from "@/features/auth/auth.service";
import { cancelEndSession } from "@/features/auth/auth.sso";
import { useActionAuth } from "@/features/auth/use.auth";
import { jotaiStore } from "@/lib/store";
import { errorAtom } from "@/shared/store";
import { makeSession } from "./session.fixture";

const END_SESSION = "https://erp.example/api/oidc/session/end";
const END_SESSION_URL = `${END_SESSION}?id_token_hint=abc&state=xyz`;

function setup() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const store = createStore();
  store.set(accessTokenAtom, "access-1");
  store.set(currentUserAtom, makeSession());
  const assign = vi.fn();
  const replace = vi.fn();
  vi.stubGlobal("location", { assign, replace, pathname: "/", search: "" });
  const submit = vi.spyOn(HTMLFormElement.prototype, "submit").mockImplementation(() => {});
  const wrapper = ({ children }: { children: ReactNode }) => (
    <Provider store={store}>
      <QueryClientProvider client={qc}>{children}</QueryClientProvider>
    </Provider>
  );
  const hook = renderHook(() => useActionAuth(), { wrapper });
  return { qc, store, assign, replace, submit, hook };
}

afterEach(() => {
  cancelEndSession();
  document.body.innerHTML = "";
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("useActionAuth.logout", () => {
  it("ends the session, clears personal caches, and posts the end-session form (AC24, F1)", async () => {
    vi.spyOn(authService, "logout").mockResolvedValue({ end_session_url: END_SESSION_URL });
    const { qc, store, assign, submit, hook } = setup();
    qc.setQueryData(["me", "session"], makeSession());

    await act(async () => {
      hook.result.current.logout.mutate();
    });

    await waitFor(() => expect(submit).toHaveBeenCalledTimes(1));
    const form = document.querySelector("form");
    expect(form?.method).toBe("post");
    expect(form?.getAttribute("action")).toBe(END_SESSION);
    expect([...new FormData(form!).entries()]).toEqual([
      ["id_token_hint", "abc"],
      ["state", "xyz"],
    ]);
    expect(assign).not.toHaveBeenCalled();
    expect(store.get(accessTokenAtom)).toBeNull();
    expect(store.get(currentUserAtom)).toBeNull();
    expect(qc.getQueryData(["me", "session"])).toBeUndefined();
  });

  it("ends at the ERP end-session form when a 401 of another request arrives during the logout (F8)", async () => {
    let finish: (value: { end_session_url: string }) => void = () => {};
    vi.spyOn(authService, "logout").mockReturnValue(new Promise((resolve) => { finish = resolve; }));
    vi.spyOn(authService, "refresh").mockRejectedValue(new ApiClientError(401, "Unauthorized"));
    const { assign, submit, hook } = setup();

    await act(async () => { hook.result.current.logout.mutate(); });
    expect(jotaiStore.get(endingSessionAtom)).toBe(true);
    // A poll or a query still in flight gets 401 after the server ended the session: its refresh fails.
    await act(async () => { hook.result.current.refresh.mutate(); });
    await waitFor(() => expect(authService.refresh).toHaveBeenCalledTimes(1));
    await act(async () => { finish({ end_session_url: END_SESSION_URL }); });

    await waitFor(() => expect(submit).toHaveBeenCalledTimes(1));
    expect(jotaiStore.get(endingSessionAtom)).toBe(true);
    expect(assign).not.toHaveBeenCalled(); // no SSO login race: the end-session POST is the one navigation
  });

  it("keeps the session and reports the error when logout fails", async () => {
    vi.spyOn(authService, "logout").mockRejectedValue(new ApiClientError(500, "Boom"));
    const { store, assign, hook } = setup();

    await act(async () => {
      hook.result.current.logout.mutate();
    });

    await waitFor(() => expect(store.get(errorAtom).message).toBe("Gagal keluar. Coba lagi."));
    expect(assign).not.toHaveBeenCalled();
    expect(jotaiStore.get(endingSessionAtom)).toBe(false);
    expect(store.get(accessTokenAtom)).toBe("access-1");
    expect(store.get(currentUserAtom)).toEqual(makeSession());
  });

  it("clears the session and shows the incomplete-logout page when the end-session URL is not http(s)", async () => {
    vi.spyOn(authService, "logout").mockResolvedValue({ end_session_url: "javascript:alert(1)" });
    const { qc, store, replace, hook } = setup();
    qc.setQueryData(["me", "session"], makeSession());

    await act(async () => {
      hook.result.current.logout.mutate();
    });

    await waitFor(() => expect(replace.mock.calls).toEqual([["/auth/sso-error?reason=logout_incomplete"]]));
    expect(store.get(accessTokenAtom)).toBeNull();
    expect(store.get(currentUserAtom)).toBeNull();
    expect(qc.getQueryData(["me", "session"])).toBeUndefined();
    expect(store.get(errorAtom).message).toBe("");
  });
});

describe("useActionAuth.refresh", () => {
  it("clears the session and starts the SSO login on 401", async () => {
    vi.spyOn(authService, "refresh").mockRejectedValue(new ApiClientError(401, "Unauthorized"));
    const { store, assign, hook } = setup();

    await act(async () => {
      hook.result.current.refresh.mutate();
    });

    await waitFor(() => expect(assign).toHaveBeenCalledTimes(1));
    expect(assign.mock.calls[0][0]).toContain("/api/auth/sso/login");
    expect(store.get(accessTokenAtom)).toBeNull();
    expect(store.get(currentUserAtom)).toBeNull();
  });

  it.each([429, 500])("keeps the session and starts no SSO login on %i (F4, FS08)", async (status) => {
    vi.spyOn(authService, "refresh").mockRejectedValue(new ApiClientError(status, "Nope"));
    const { store, assign, hook } = setup();

    await act(async () => {
      hook.result.current.refresh.mutate();
    });

    await waitFor(() => expect(hook.result.current.refresh.isError).toBe(true));
    expect(assign).not.toHaveBeenCalled();
    expect(store.get(accessTokenAtom)).toBe("access-1");
    expect(store.get(currentUserAtom)).toEqual(makeSession());
  });
});
