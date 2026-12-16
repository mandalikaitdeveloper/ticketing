import type { Context } from 'hono';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import { env } from '../../config/env.js';
import { sendSuccess } from '../../lib/api.response.js';
import { logActivityFor } from '../../lib/activity-logger.js';
import * as authService from './auth.service.js';
import { refreshCookieOptions, getDevice } from './auth.shared.js';
import { buildEndSessionUrl } from './sso/sso.service.js';
import type { ResponseRefreshDTO } from './auth.schema.js';

// The refresh token comes from the HttpOnly cookie only, never from the body (FS02).
export async function refreshHandler(c: Context) {
  const rawToken = getCookie(c, env.REFRESH_COOKIE_NAME);
  c.header('Cache-Control', 'no-store');
  const { refreshToken, refreshTokenExpiresIn, accessToken, accessTokenExpiresIn } = await authService.refresh(rawToken, getDevice(c));
  setCookie(c, env.REFRESH_COOKIE_NAME, refreshToken, refreshCookieOptions(refreshTokenExpiresIn));
  const body: ResponseRefreshDTO = { accessToken, accessTokenExpiresIn };
  return sendSuccess(c, body);
}

export async function logoutHandler(c: Context) {
  const rawToken = getCookie(c, env.REFRESH_COOKIE_NAME);
  deleteCookie(c, env.REFRESH_COOKIE_NAME, refreshCookieOptions(0));
  c.header('Cache-Control', 'no-store');
  const session = await authService.logout(rawToken);
  await logActivityFor(session.email, 'LOGOUT', 'User logged out');
  const end_session_url = await buildEndSessionUrl(session.id_token);
  return sendSuccess(c, { end_session_url });
}
