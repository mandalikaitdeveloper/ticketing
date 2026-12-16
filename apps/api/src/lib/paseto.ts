import { randomBytes } from "node:crypto";
import { LocalProtocol } from "paseto";
import { DecryptFactory, EncryptFactory, LocalKeyFromCryptoKey } from "paseto/v3/local";
import { env } from "../config/env.js";

export type AccessClaims = {
    sub: string;
    role: string;
    perms: string[];
    is_system: boolean;
    email: string;
    // Ticketing session id (SsoSession.id). Missing only on tokens that tests build by hand.
    fid?: string;
    type: "access";
};
export type RefreshClaims = {
    sub: string;
    jti: string;
    fid: string;
    type: "refresh";
};

function makeExp(ttlSeconds: number): string {
    return new Date(Date.now() + ttlSeconds * 1000).toISOString();
}

// paseto 4, protocol v3.local (ADR 0008). Tokens keep the format that paseto 3.1.4 wrote.
const v3Local = new LocalProtocol(EncryptFactory, DecryptFactory);
type LocalKey = ReturnType<typeof LocalKeyFromCryptoKey>;

async function importLocalKey(keyHex: string): Promise<LocalKey> {
    const raw = Buffer.from(keyHex, "hex");
    return LocalKeyFromCryptoKey(await crypto.subtle.importKey("raw", raw, "HKDF", false, ["deriveBits"]));
}

/** The token functions for one 64-hex key. The exports below bind it to PASETO_LOCAL_KEY (ADR 0008). */
export function createTokenCodec(keyHex: string) {
    // Imported once, on the first token operation; no top-level await.
    let key: Promise<LocalKey> | undefined;
    const localKey = () => (key ??= importLocalKey(keyHex));

    return {
        // `exp` is explicit, so the library default lifetime is never used.
        async encryptAccess(claims: Omit<AccessClaims, "type">): Promise<string> {
            return v3Local.Encrypt(await localKey(), { ...claims, type: "access", exp: makeExp(env.ACCESS_TOKEN_TTL_SEC) });
        },
        async encryptRefresh(claims: Omit<RefreshClaims, "type">): Promise<string> {
            return v3Local.Encrypt(await localKey(), { ...claims, type: "refresh", exp: makeExp(env.REFRESH_TOKEN_TTL_SEC) });
        },
        // Decrypt returns the generic PASETO `Claims`; the cast restores the session claim types. The payload is
        // authenticated, so only this server can have written it.
        async decryptAccess(token: string): Promise<AccessClaims> {
            const payload = (await v3Local.Decrypt(await localKey(), token)).claims as unknown as AccessClaims;
            if (payload.type !== "access") throw new Error("Not an access token");
            return payload;
        },
        async decryptRefresh(token: string): Promise<RefreshClaims> {
            const payload = (await v3Local.Decrypt(await localKey(), token)).claims as unknown as RefreshClaims;
            if (payload.type !== "refresh") throw new Error("Not a refresh token");
            return payload;
        },
    };
}

const sessionTokens = createTokenCodec(env.PASETO_LOCAL_KEY);

export const encryptAccess = sessionTokens.encryptAccess;
export const encryptRefresh = sessionTokens.encryptRefresh;
export const decryptAccess = sessionTokens.decryptAccess;
export const decryptRefresh = sessionTokens.decryptRefresh;

export function newJti(): string {
    return randomBytes(32).toString("hex");
}
