import app from "../../../app.js";
import { env } from "../../../config/env.js";
import { oidcHttp, resetOidcConfig } from "../../../modules/auth/sso/sso.shared.js";
import { createFakeProvider, type FakeProvider } from "./fake-provider.js";

export const LOGIN_COOKIE = "TICKETING-SSO-LOGIN";
export const errorUrl = (reason: string) => `${env.WEB_APP_URL}/auth/sso-error?reason=${reason}`;

/** Route openid-client through the fake provider and forget the cached discovery document. */
export async function useFakeProvider(): Promise<FakeProvider> {
    const provider = await createFakeProvider();
    oidcHttp.fetch = provider.fetch;
    resetOidcConfig();
    return provider;
}

export function cookieValue(res: Response, name: string): string | undefined {
    const line = res.headers.getSetCookie().find((c) => c.startsWith(`${name}=`));
    return line?.split(";")[0]?.slice(name.length + 1);
}

export const setCookieLine = (res: Response, name: string): string =>
    res.headers.getSetCookie().find((c) => c.startsWith(`${name}=`)) ?? "";

export async function startLogin(returnTo?: string) {
    const query = returnTo === undefined ? "" : `?return_to=${encodeURIComponent(returnTo)}`;
    const res = await app.request(`/api/auth/sso/login${query}`);
    const location = res.headers.get("location") ?? "";
    const authorize = location ? new URL(location) : undefined;
    return {
        res,
        authorize,
        loginId: cookieValue(res, LOGIN_COOKIE),
        state: authorize?.searchParams.get("state") ?? "",
        nonce: authorize?.searchParams.get("nonce") ?? "",
        challenge: authorize?.searchParams.get("code_challenge") ?? "",
    };
}

export async function callback(params: Record<string, string>, loginId?: string): Promise<Response> {
    const query = new URLSearchParams(params).toString();
    return app.request(`/api/auth/sso/callback?${query}`, {
        headers: loginId ? { Cookie: `${LOGIN_COOKIE}=${loginId}` } : {},
    });
}
