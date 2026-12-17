// app/src/features/auth/use.auth.ts
// Hook split per frontend-dev-flow: READ / ACTION / wrapper.
// useFormAuth (login) is gone: ERP-FLAMBOYAN is the only login.
// useAuthDetail & useAuthTableState = N/A for auth.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAtomValue, useSetAtom } from "jotai";
import { ApiClientError } from "@/lib/api";
import { ME_KEY, meQueries } from "@/features/me/me.queries";
import { errorAtom } from "@/shared/store";
import * as authService from "./auth.service";
import { dedupRefresh } from "./auth.refresh-lock";
import { autoSsoLogin, beginEndSession, cancelEndSession, clearSsoAttempts, currentReturnTo, goToEndSession } from "./auth.sso";
import {
  clearSessionAtom,
  currentUserAtom,
  isAuthenticatedAtom,
  setTokensAtom,
} from "./auth.store";
import type { ResponseRefreshDTO } from "@ticketing/shared/auth/auth.schema";
import type { ResponseLogoutDTO } from "./auth.schema";

/** ACTION — refresh + logout. */
export const useActionAuth = () => {
  const qc = useQueryClient();
  const setTokens = useSetAtom(setTokensAtom);
  const clearSession = useSetAtom(clearSessionAtom);
  const setErr = useSetAtom(errorAtom);

  const refresh = useMutation<ResponseRefreshDTO, ApiClientError, void>({
    mutationKey: ["auth.refresh"],
    mutationFn: () => dedupRefresh(() => authService.refresh()),
    onSuccess: (data) => setTokens(data),
    // Only a 401 means the session is gone. A 429 or a network error keeps it (FS08).
    onError: (error) => {
      if (error.status !== 401) return;
      clearSession();
      autoSsoLogin(currentReturnTo());
    },
  });

  // Ends the Ticketing session, then sends the browser to the ERP end-session URL (AC24).
  // The session is already gone when the response arrives, so it is cleared first. A failed
  // request keeps the session and shows the error so the user can try again.
  const logout = useMutation<ResponseLogoutDTO, ApiClientError, void>({
    mutationKey: ["auth.logout"],
    mutationFn: () => authService.logout(),
    onMutate: () => beginEndSession(),
    onSuccess: ({ end_session_url }) => {
      clearSession();
      qc.removeQueries({ queryKey: [ME_KEY] });
      clearSsoAttempts();
      goToEndSession(end_session_url);
    },
    onError: () => {
      cancelEndSession();
      setErr({ message: "Gagal keluar. Coba lagi." });
    },
  });

  return { refresh, logout };
};

/** Wrapper — component-ready bundled state. */
export const useAuthQuery = () => {
  const isAuthenticated = useAtomValue(isAuthenticatedAtom);
  const me = useQuery({ ...meQueries.session(), enabled: isAuthenticated });
  const userInStore = useAtomValue(currentUserAtom);

  return {
    user: me.data ?? userInStore ?? null,
    isAuthenticated,
    isLoading: me.isLoading,
    isError: me.isError,
    error: me.error,
  };
};
