import * as client from "openid-client";
import * as jose from "jose";
import { env } from "../../../config/env.js";

const REQUEST_TIMEOUT_MS = 10_000;
/** The largest answer body that the transport reads from ERP: discovery, JWKS, and token answers are small (S23). */
export const MAX_RESPONSE_BYTES = 1024 * 1024;

/** A request to ERP failed before ERP answered (network error or timeout). Maps to `provider_error`. */
export class ProviderRequestError extends Error {}

/** The HTTP transport of openid-client. A test replaces `fetch` to talk to a fake provider (plan N6). */
export const oidcHttp: { fetch: (url: string, init: RequestInit) => Promise<Response> } = {
    fetch: (url, init) => fetch(url, init),
};

/** A failed discovery is kept this long, so a burst makes one outbound call (review M3). */
export const DISCOVERY_FAILURE_TTL_MS = 5000;

let configPromise: Promise<client.Configuration> | undefined;
let failure: { error: unknown; until: number } | undefined;
let jwks: ReturnType<typeof jose.createRemoteJWKSet> | undefined;

/** ERP discovery, cached. A failed discovery is cached for DISCOVERY_FAILURE_TTL_MS, then the next request tries again. */
export function getOidcConfig(): Promise<client.Configuration> {
    if (failure && Date.now() < failure.until) return Promise.reject(failure.error);
    failure = undefined;
    configPromise ??= discover().catch((error: unknown) => {
        configPromise = undefined;
        failure = { error, until: Date.now() + DISCOVERY_FAILURE_TTL_MS };
        throw error;
    });
    return configPromise;
}

export function resetOidcConfig(): void {
    configPromise = undefined;
    failure = undefined;
    jwks = undefined;
}

/**
 * Verify a JWT that ERP signed (BR2, BR4): ES256 signature against the ERP JWKS, `iss`, `aud`, and `exp`.
 * openid-client checks the claims of an ID token but not its signature, so the callback calls this too.
 */
export async function verifyErpJwt(token: string, config: client.Configuration, requiredClaims: string[] = []): Promise<jose.JWTPayload> {
    const jwksUri = config.serverMetadata().jwks_uri;
    if (!jwksUri) throw new ProviderRequestError("ERP discovery has no jwks_uri");
    jwks ??= jose.createRemoteJWKSet(new URL(jwksUri), { [jose.customFetch]: transport, timeoutDuration: REQUEST_TIMEOUT_MS });
    const { payload } = await jose.jwtVerify(token, jwks, {
        issuer: env.ERP_OIDC_ISSUER,
        audience: env.ERP_OIDC_CLIENT_ID,
        algorithms: ["ES256"],
        requiredClaims,
    });
    return payload;
}

// The shape openid-client and jose hand to a custom fetch; `body` is absent on a GET.
type TransportOptions = {
    body?: client.FetchBody;
    headers: Headers | Record<string, string>;
    method: string;
    redirect: "manual" | "follow" | "error";
    signal?: AbortSignal;
};

/** Refuse by Content-Length, then count while streaming; hand the parser a body that is already within the cap (S23). */
async function capBody(response: Response): Promise<Response> {
    const declared = Number(response.headers.get("content-length"));
    if (Number.isFinite(declared) && declared > MAX_RESPONSE_BYTES) {
        await response.body?.cancel();
        throw new ProviderRequestError("ERP response too large");
    }
    if (!response.body) return response;
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    for (;;) {
        // Sequential by nature: each read depends on the previous one.
        const { done, value } = await reader.read();
        if (done) break;
        total += value.byteLength;
        if (total > MAX_RESPONSE_BYTES) {
            await reader.cancel();
            throw new ProviderRequestError("ERP response too large");
        }
        chunks.push(value);
    }
    const headers = new Headers(response.headers);
    headers.delete("content-length");
    return new Response(new Blob(chunks as BlobPart[]), { status: response.status, statusText: response.statusText, headers });
}

const transport = async (url: string, options: TransportOptions): Promise<Response> => {
    try {
        const response = await oidcHttp.fetch(url, { ...options, body: options.body as BodyInit | undefined, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
        return await capBody(response);
    } catch (error) {
        throw new ProviderRequestError("ERP request failed", { cause: error });
    }
};

async function discover(): Promise<client.Configuration> {
    const config = await client.discovery(
        new URL(env.ERP_OIDC_ISSUER),
        env.ERP_OIDC_CLIENT_ID,
        env.ERP_OIDC_CLIENT_SECRET,
        client.ClientSecretBasic(env.ERP_OIDC_CLIENT_SECRET),
        // Plain http only outside production; env.ts refuses http URLs in production.
        { execute: env.isProduction ? [] : [client.allowInsecureRequests], [client.customFetch]: transport },
    );
    config[client.customFetch] = transport;
    return config;
}
