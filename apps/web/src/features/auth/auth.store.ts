// app/src/features/auth/auth.store.ts
import { atom } from "jotai";
import { effectiveKeys } from "@ticketing/shared/rbac/scope";
import type { ResponseRefreshDTO } from "@ticketing/shared/auth/auth.schema";
import type { ResponseMeSessionDTO } from "./auth.schema";

export const accessTokenAtom = atom<string | null>(null);
export const accessTokenExpiresAtAtom = atom<number | null>(null); // epoch ms
export const currentUserAtom = atom<ResponseMeSessionDTO | null>(null);
export const endingSessionAtom = atom(false);

export const isAuthenticatedAtom = atom((get) => !!get(accessTokenAtom));

/**
 * Effective permission keys of the current user (empty when unauthenticated). An `is_system` account also
 * counts every non-actor key, never an actor key (BR8). The check is a UX hint; the server decides (S01).
 */
export const permissionsAtom = atom((get) => {
  const user = get(currentUserAtom);
  return user ? effectiveKeys({ is_system: user.is_system, keys: user.permissions }) : [];
});

/** Rotate access token after /api/auth/refresh — user unchanged. */
export const setTokensAtom = atom(null, (_get, set, tokens: ResponseRefreshDTO) => {
  set(accessTokenAtom, tokens.accessToken);
  set(accessTokenExpiresAtAtom, Date.now() + tokens.accessTokenExpiresIn * 1000);
});

/** Clear all session state — post-logout / failed 401 retry. */
export const clearSessionAtom = atom(null, (_get, set) => {
  set(currentUserAtom, null);
  set(accessTokenAtom, null);
  set(accessTokenExpiresAtAtom, null);
});
