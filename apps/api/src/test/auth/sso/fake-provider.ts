import { SignJWT, exportJWK, generateKeyPair, type CryptoKey } from "jose";
import { createHash } from "node:crypto";
import { env } from "../../../config/env.js";

// Fake ERP provider (plan N6): an ES256 key pair, discovery, JWKS, and a token endpoint, served through the
// custom fetch of openid-client. It never opens a socket and never calls a real ERP.
const CLIENT_SECRET = env.ERP_OIDC_CLIENT_SECRET;

type CodeSpec = {
    nonce: string;
    codeChallenge?: string;
    sub?: string;
    sid?: string | null;
    aud?: string;
    iss?: string;
    /** Seconds from now; negative = already expired. */
    expiresInSec?: number;
    signWith?: "good" | "other";
    claims?: Record<string, unknown>;
};

export type FakeProvider = Awaited<ReturnType<typeof createFakeProvider>>;

export async function createFakeProvider() {
    const good = await generateKeyPair("ES256");
    const other = await generateKeyPair("ES256");
    const jwk = { ...(await exportJWK(good.publicKey)), kid: "k1", alg: "ES256", use: "sig" };
    const issuer = env.ERP_OIDC_ISSUER;
    const codes = new Map<string, CodeSpec>();
    const state = { tokenStatus: 200, networkDown: false, tokenRequests: 0 };

    async function idToken(spec: CodeSpec): Promise<string> {
        const key: CryptoKey = spec.signWith === "other" ? other.privateKey : good.privateKey;
        const claims: Record<string, unknown> = {
            nonce: spec.nonce,
            email: "dev@erp.local",
            name: "Dev",
            erp_is_system: false,
            erp_division: "it",
            erp_position: "lead",
            app_permissions: [],
            ...spec.claims,
        };
        if (spec.sid !== null) claims.sid = spec.sid ?? "sid-1";
        return new SignJWT(claims)
            .setProtectedHeader({ alg: "ES256", kid: "k1" })
            .setIssuer(spec.iss ?? issuer)
            .setAudience(spec.aud ?? env.ERP_OIDC_CLIENT_ID)
            .setSubject(spec.sub ?? "acc-1")
            .setIssuedAt(Math.floor(Date.now() / 1000) - 10)
            .setExpirationTime(Math.floor(Date.now() / 1000) + (spec.expiresInSec ?? 300))
            .sign(key);
    }

    async function fetchImpl(input: string | URL | Request, init?: RequestInit): Promise<Response> {
        if (state.networkDown) throw new TypeError("fetch failed");
        const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
        const path = url.href.slice(issuer.length);
        if (path === "/.well-known/openid-configuration") {
            return Response.json({
                issuer,
                authorization_endpoint: `${issuer}/authorize`,
                token_endpoint: `${issuer}/token`,
                jwks_uri: `${issuer}/jwks`,
                end_session_endpoint: `${issuer}/logout`,
                response_types_supported: ["code"],
                subject_types_supported: ["public"],
                id_token_signing_alg_values_supported: ["ES256"],
                token_endpoint_auth_methods_supported: ["client_secret_basic"],
                code_challenge_methods_supported: ["S256"],
                backchannel_logout_supported: true,
                backchannel_logout_session_supported: true,
            });
        }
        if (path === "/jwks") return Response.json({ keys: [jwk] });
        if (path === "/token") {
            state.tokenRequests += 1;
            if (state.tokenStatus !== 200) return Response.json({ error: "server_error" }, { status: state.tokenStatus });
            const headers = new Headers(init?.headers);
            // RFC 6749 §2.3.1: the client form-encodes id and secret before base64, so decode them again.
            const basic = atob((headers.get("authorization") ?? "").replace(/^Basic /, "")).split(":");
            if (basic.map(decodeURIComponent).join(":") !== `${env.ERP_OIDC_CLIENT_ID}:${CLIENT_SECRET}`) {
                return Response.json({ error: "invalid_client" }, { status: 401 });
            }
            const body = new URLSearchParams(String(init?.body ?? ""));
            const spec = codes.get(body.get("code") ?? "");
            codes.delete(body.get("code") ?? "");
            const verifier = body.get("code_verifier");
            const challenge = verifier ? createHash("sha256").update(verifier).digest("base64url") : undefined;
            if (!spec || !verifier || (spec.codeChallenge && spec.codeChallenge !== challenge)) {
                return Response.json({ error: "invalid_grant" }, { status: 400 });
            }
            return Response.json({ access_token: "opaque", token_type: "Bearer", id_token: await idToken(spec), expires_in: 300 });
        }
        return new Response("not found", { status: 404 });
    }

    return {
        issuer,
        fetch: fetchImpl,
        state,
        /** Register a code that the token endpoint exchanges for an ID token built from `spec`. */
        issueCode(spec: CodeSpec): string {
            const code = `code-${crypto.randomUUID()}`;
            codes.set(code, spec);
            return code;
        },
        /** An ID-token-like JWT signed with the provider key (used for logout tokens in T15). */
        async sign(claims: Record<string, unknown>, options: { signWith?: "good" | "other"; iss?: string; aud?: string; expiresInSec?: number } = {}): Promise<string> {
            return new SignJWT(claims)
                .setProtectedHeader({ alg: "ES256", kid: "k1" })
                .setIssuer(options.iss ?? issuer)
                .setAudience(options.aud ?? env.ERP_OIDC_CLIENT_ID)
                .setIssuedAt(Math.floor(Date.now() / 1000))
                .setExpirationTime(Math.floor(Date.now() / 1000) + (options.expiresInSec ?? 120))
                .sign(options.signWith === "other" ? other.privateKey : good.privateKey);
        },
    };
}
