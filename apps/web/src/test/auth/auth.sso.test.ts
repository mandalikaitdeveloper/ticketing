import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { goToEndSession, ssoLoginUrl, startSsoLogin } from "@/features/auth/auth.sso";

// In the node test env backendOrigin() resolves to the server fallback.
const LOGIN = "http://localhost:4000/api/auth/sso/login";
// The loop breaker has its own web-only reason: "provider_error" would blame ERP for a stopped loop.
const ERROR_PAGE = "/auth/sso-error?reason=auto_login_stopped";
const SIGNED_OUT = "/auth/signed-out";
const LOGOUT_INCOMPLETE = "/auth/sso-error?reason=logout_incomplete";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("ssoLoginUrl", () => {
  it("has no return_to when none is given", () => {
    expect(ssoLoginUrl()).toBe(LOGIN);
  });

  it("encodes the current path and query as return_to", () => {
    expect(ssoLoginUrl("/activity-log?page=2")).toBe(`${LOGIN}?return_to=%2Factivity-log%3Fpage%3D2`);
  });

  it.each([
    ["a full URL", "https://evil.example/x"],
    ["a protocol-relative URL", "//evil.example"],
    ["a backslash path", "/\\evil.example"],
    ["a tab inside the slashes", "/\t/evil.example"],
    ["a line break inside the slashes", "/\n/evil.example"],
    ["a carriage return inside the slashes", "/\r/evil.example"],
    ["a javascript URL", "javascript:alert(1)"],
    ["an empty value", ""],
    ["a relative path", "inventory"],
    ["a signed-out page", "/auth/signed-out"],
    ["an SSO error page", "/auth/sso-error?reason=access_denied"],
  ])("drops return_to for %s", (_name, value) => {
    expect(ssoLoginUrl(value)).toBe(LOGIN);
  });
});

describe("startSsoLogin", () => {
  it("navigates the browser to the SSO login with a full page navigation", () => {
    const assign = vi.fn();
    vi.stubGlobal("window", { location: { assign } });

    startSsoLogin("/me");

    expect(assign.mock.calls).toEqual([[`${LOGIN}?return_to=%2Fme`]]);
  });
});

describe("goToEndSession", () => {
  const END_SESSION = "https://erp.example/api/oidc/session/end";

  function stubBrowser() {
    const assign = vi.fn();
    const replace = vi.fn();
    const submit = vi.fn();
    const inputs: { type: string; name: string; value: string }[] = [];
    const form = {
      method: "",
      action: "",
      style: { display: "" },
      appendChild: (input: { type: string; name: string; value: string }) => void inputs.push(input),
      submit,
    };
    const append = vi.fn();
    const listeners = new Map<string, (event: { effectiveDirective: string }) => void>();
    const windowListeners = new Map<string, () => void>();
    vi.stubGlobal("window", {
      location: { assign, replace, origin: "https://ticketing.example" },
      addEventListener: (type: string, listener: () => void) => void windowListeners.set(type, listener),
      removeEventListener: (type: string) => void windowListeners.delete(type),
    });
    vi.stubGlobal("document", {
      createElement: (tag: string) => (tag === "form" ? form : { type: "", name: "", value: "" }),
      body: { appendChild: append },
      addEventListener: (type: string, listener: (event: { effectiveDirective: string }) => void) => void listeners.set(type, listener),
      removeEventListener: (type: string) => void listeners.delete(type),
    });
    const violate = (effectiveDirective: string) => listeners.get("securitypolicyviolation")?.({ effectiveDirective });
    const startLeaving = () => windowListeners.get("beforeunload")?.();
    return { assign, replace, submit, inputs, form, append, listeners, violate, startLeaving };
  }

  // Ragel #4: a CSP that blocks the POST left the logout spinner forever while the ERP session stayed alive.
  it("shows the incomplete-logout page when the CSP blocks the end-session form", () => {
    const { replace, violate, listeners } = stubBrowser();

    goToEndSession(`${END_SESSION}?id_token_hint=abc`);
    violate("form-action");

    expect(replace.mock.calls).toEqual([[LOGOUT_INCOMPLETE]]);
    expect(listeners.has("securitypolicyviolation")).toBe(false);
  });

  it("ignores a CSP violation of another directive", () => {
    const { replace, violate } = stubBrowser();

    goToEndSession(`${END_SESSION}?id_token_hint=abc`);
    violate("img-src");

    expect(replace).not.toHaveBeenCalled();
  });

  it("shows the incomplete-logout page when the browser has not left the page after 10 s", () => {
    vi.useFakeTimers();
    const { replace } = stubBrowser();

    goToEndSession(`${END_SESSION}?id_token_hint=abc`);
    vi.advanceTimersByTime(9_999);
    expect(replace).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);

    expect(replace.mock.calls).toEqual([[LOGOUT_INCOMPLETE]]);
  });

  it("does not cut off a slow ERP answer once the navigation has started", () => {
    vi.useFakeTimers();
    const { replace, startLeaving } = stubBrowser();

    goToEndSession(`${END_SESSION}?id_token_hint=abc`);
    startLeaving();
    vi.advanceTimersByTime(60_000);

    expect(replace).not.toHaveBeenCalled();
  });

  it("posts a hidden form to the end-session URL without a query string (F1)", () => {
    const { assign, submit, inputs, form, append } = stubBrowser();

    goToEndSession(`${END_SESSION}?id_token_hint=abc&post_logout_redirect_uri=https%3A%2F%2Fticketing.example%2Fauth%2Fsigned-out&state=xyz`);

    expect(form.method).toBe("post");
    expect(form.action).toBe(END_SESSION);
    expect(inputs).toEqual([
      { type: "hidden", name: "id_token_hint", value: "abc" },
      { type: "hidden", name: "post_logout_redirect_uri", value: "https://ticketing.example/auth/signed-out" },
      { type: "hidden", name: "state", value: "xyz" },
    ]);
    expect(append.mock.calls).toEqual([[form]]);
    expect(submit).toHaveBeenCalledTimes(1);
    expect(assign).not.toHaveBeenCalled();
  });

  it("never puts id_token_hint in a navigated URL (F1)", () => {
    const { assign } = stubBrowser();

    goToEndSession(`${END_SESSION}?id_token_hint=abc`);

    expect(assign.mock.calls.flat().join("|")).not.toContain("id_token_hint");
  });

  // The API falls back to ERP_POST_LOGOUT_REDIRECT_URI when ERP is unreachable. Its origin can differ from the
  // page origin (localhost vs 127.0.0.1, a proxy host), so only the path identifies the fallback.
  it.each([
    "javascript:alert(1)",
    "data:text/html,x",
    "not a url",
    `https://ticketing.example${SIGNED_OUT}`,
    `https://ticketing.example${SIGNED_OUT}/`,
    `http://127.0.0.1:4001${SIGNED_OUT}`,
    `https://proxy.example${SIGNED_OUT}?state=x`,
  ])(
    "shows the incomplete-logout page without posting or restarting login for %s",
    (url) => {
      const { assign, replace, submit } = stubBrowser();

      goToEndSession(url);

      expect(replace.mock.calls).toEqual([[LOGOUT_INCOMPLETE]]);
      expect(assign).not.toHaveBeenCalled();
      expect(submit).not.toHaveBeenCalled();
    },
  );
});

describe("autoSsoLogin loop breaker", () => {
  let storage: Map<string, string>;
  let assign: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-17T09:00:00+07:00"));
    storage = new Map();
    assign = vi.fn();
    stubWindow();
  });

  function stubWindow(sessionStorage?: Storage) {
    vi.stubGlobal("window", {
      location: { assign },
      sessionStorage: sessionStorage ?? {
        getItem: (key: string) => storage.get(key) ?? null,
        setItem: (key: string, value: string) => void storage.set(key, value),
        removeItem: (key: string) => void storage.delete(key),
      },
    });
  }

  // One call = one page load: a fresh module has no in-page state, like the page after the callback.
  async function pageLoad() {
    vi.resetModules();
    return import("@/features/auth/auth.sso");
  }

  it("goes to the SSO error page on the third call inside 30 s, and not to the SSO login", async () => {
    for (const step of [1, 2]) {
      (await pageLoad()).autoSsoLogin("/me");
      expect(assign).toHaveBeenCalledTimes(step);
      vi.advanceTimersByTime(5_000);
    }

    (await pageLoad()).autoSsoLogin("/me");

    expect(assign.mock.calls).toEqual([
      [`${LOGIN}?return_to=%2Fme`],
      [`${LOGIN}?return_to=%2Fme`],
      [ERROR_PAGE],
    ]);
  });

  it("resets the counter after it sends the user to the error page", async () => {
    for (let i = 0; i < 3; i++) (await pageLoad()).autoSsoLogin();

    (await pageLoad()).autoSsoLogin();

    expect(assign.mock.calls.at(-1)).toEqual([LOGIN]);
  });

  it("does not trip when the attempts are more than 30 s apart", async () => {
    for (let i = 0; i < 4; i++) {
      (await pageLoad()).autoSsoLogin();
      vi.advanceTimersByTime(31_000);
    }

    expect(assign.mock.calls).toEqual(Array(4).fill([LOGIN]));
  });

  it("starts the SSO login only once for the calls of one page (parallel 401 responses)", async () => {
    const sso = await pageLoad();

    sso.autoSsoLogin("/me");
    sso.autoSsoLogin("/me");
    sso.autoSsoLogin("/me");

    expect(assign.mock.calls).toEqual([[`${LOGIN}?return_to=%2Fme`]]);
  });

  it("starts no SSO login while the logout runs, so the end-session POST is the only navigation (F8)", async () => {
    const sso = await pageLoad();

    sso.beginEndSession();
    sso.autoSsoLogin("/me");

    expect(assign).not.toHaveBeenCalled();
    expect(storage.size).toBe(0);
  });

  it("starts the SSO login again when the logout failed and the user stays (F8)", async () => {
    const sso = await pageLoad();

    sso.beginEndSession();
    sso.cancelEndSession();
    sso.autoSsoLogin("/me");

    expect(assign.mock.calls).toEqual([[`${LOGIN}?return_to=%2Fme`]]);
  });

  // The redirect of /auth/signed-out is the one planned step after the ERP logout, not a loop. Counting it
  // tripped the breaker when the user opened Ticketing again within 30 s.
  it("does not count the SSO login of the signed-out page", async () => {
    stubWindow();
    const replace = vi.fn();
    vi.stubGlobal("window", { ...window, location: { assign, replace } });

    (await pageLoad()).startSsoLoginAfterSignOut();
    expect(replace).toHaveBeenCalledTimes(1);
    expect(storage.size).toBe(0);

    for (const step of [1, 2]) {
      (await pageLoad()).autoSsoLogin("/");
      vi.advanceTimersByTime(5_000);
      expect(assign.mock.calls.at(-1)?.[0]).not.toBe(ERROR_PAGE);
      expect(assign).toHaveBeenCalledTimes(step);
    }

    // A real loop after the logout (callback → app page without a session → SSO again) still trips.
    (await pageLoad()).autoSsoLogin("/");
    expect(assign.mock.calls.at(-1)).toEqual([ERROR_PAGE]);
  });

  it("clearSsoAttempts resets the counter", async () => {
    (await pageLoad()).autoSsoLogin();
    (await pageLoad()).autoSsoLogin();
    (await pageLoad()).clearSsoAttempts();

    (await pageLoad()).autoSsoLogin();

    expect(assign.mock.calls.at(-1)).toEqual([LOGIN]);
  });

  const throwing = (method: "getItem" | "setItem") =>
    ({
      getItem: () => {
        if (method === "getItem") throw new Error("denied");
        return null;
      },
      setItem: () => {
        if (method === "setItem") throw new Error("denied");
      },
      removeItem: () => {},
    }) as unknown as Storage;

  it.each(["getItem", "setItem"] as const)(
    "goes to the SSO error page, not to the SSO login, when sessionStorage.%s throws (F3)",
    async (method) => {
      stubWindow(throwing(method));

      (await pageLoad()).autoSsoLogin("/me");

      expect(assign.mock.calls).toEqual([[ERROR_PAGE]]);
    },
  );

  it("clearSsoAttempts does not throw when sessionStorage throws", async () => {
    stubWindow({
      getItem: () => {
        throw new Error("denied");
      },
      setItem: () => {
        throw new Error("denied");
      },
      removeItem: () => {
        throw new Error("denied");
      },
    } as unknown as Storage);

    const sso = await pageLoad();
    expect(() => sso.clearSsoAttempts()).not.toThrow();
  });

  it("stores only attempt time stamps: no token, no path", async () => {
    (await pageLoad()).autoSsoLogin("/secret/path?token=abc");

    const stored = [...storage.values()].join("|");
    expect(stored).not.toContain("secret");
    expect(stored).not.toContain("token");
    expect(JSON.parse([...storage.values()][0]!)).toEqual([Date.now()]);
  });
});

// A page restored from the back-forward cache keeps its in-memory state: the logout flag and the spinner.
describe("reloadIfRestoredWhileLeaving", () => {
  let reload: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    reload = vi.fn();
    vi.stubGlobal("window", {
      location: { assign: vi.fn(), replace: vi.fn(), reload },
      sessionStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    });
  });

  async function freshModules() {
    vi.resetModules();
    const sso = await import("@/features/auth/auth.sso");
    const { jotaiStore } = await import("@/lib/store");
    const { endingSessionAtom } = await import("@/features/auth/auth.store");
    return { sso, jotaiStore, endingSessionAtom };
  }

  const pageshow = (persisted: boolean) => ({ persisted }) as PageTransitionEvent;

  it("reloads a restored page while the logout is in progress", async () => {
    const { sso } = await freshModules();
    sso.beginEndSession();

    sso.reloadIfRestoredWhileLeaving(pageshow(true));

    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("reloads a restored page after it started the SSO login", async () => {
    const { sso } = await freshModules();
    sso.autoSsoLogin("/me");

    sso.reloadIfRestoredWhileLeaving(pageshow(true));

    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("does not reload a restored page that was not leaving", async () => {
    const { sso } = await freshModules();

    sso.reloadIfRestoredWhileLeaving(pageshow(true));

    expect(reload).not.toHaveBeenCalled();
  });

  it("does not reload a normal page load", async () => {
    const { sso, jotaiStore, endingSessionAtom } = await freshModules();
    jotaiStore.set(endingSessionAtom, true);

    sso.reloadIfRestoredWhileLeaving(pageshow(false));

    expect(reload).not.toHaveBeenCalled();
  });
});
