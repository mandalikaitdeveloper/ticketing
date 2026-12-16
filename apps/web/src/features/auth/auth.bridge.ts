// app/src/features/auth/auth.bridge.ts
import { ApiClientError, setAuthBridge } from "@/lib/api";
import { jotaiStore } from "@/lib/store";
import * as authService from "./auth.service";
import { autoSsoLogin, currentReturnTo } from "./auth.sso";
import { dedupRefresh } from "./auth.refresh-lock";
import { accessTokenAtom, clearSessionAtom, setTokensAtom } from "./auth.store";

let registered = false;
/**
 * Wires the auth store + service into the dependency-free API client.
 * Call once at startup (router.tsx getRouter). Idempotent.
 */
export function registerAuthBridge(): void {
  if (registered) return;
  registered = true;
  setAuthBridge({
    getToken: () => jotaiStore.get(accessTokenAtom),
    refresh: async () => {
      try {
        const tokens = await dedupRefresh(() => authService.refresh());
        jotaiStore.set(setTokensAtom, tokens);
      } catch (err) {
        // 401: the Ticketing session ended or passed its 12 h limit (AC26). A 429 is not a logout.
        if (err instanceof ApiClientError && err.status === 401) {
          jotaiStore.set(clearSessionAtom);
          autoSsoLogin(currentReturnTo());
        }
        throw err;
      }
    },
    onAuthFail: () => jotaiStore.set(clearSessionAtom),
  });
}
