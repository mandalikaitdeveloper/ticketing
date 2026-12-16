// app/src/features/auth/auth.store.ts
import { atom } from "jotai";
import { WILDCARD_PERMISSION } from "@/shared/permissions";
import type { ResponseRefreshDTO } from "@ticketing/shared/auth/auth.schema";
import type { ResponseMeSessionDTO } from "./auth.schema";

export const accessTokenAtom = atom<string | null>(null);
export const accessTokenExpiresAtAtom = atom<number | null>(null); // epoch ms
export const currentUserAtom = atom<ResponseMeSessionDTO | null>(null);

export const isAuthenticatedAtom = atom((get) => !!get(accessTokenAtom));

/** Permission keys held by the current user (empty when unauthenticated). */
export const permissionsAtom = atom((get) => get(currentUserAtom)?.permissions ?? []);

/** True when the user bypasses every permission check (`is_system` or the wildcard permission). */
export const isSuperAdminAtom = atom((get) => {
  const user = get(currentUserAtom);
  if (!user) return false;
  return user.is_system || user.permissions.includes(WILDCARD_PERMISSION);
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
