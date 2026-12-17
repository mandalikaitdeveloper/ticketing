import { createHash, randomBytes } from "node:crypto";

// erp_<prefix>_<secret>: the prefix is the public part (stored in plaintext); the secret is 32 bytes in base64url (43 characters).
const KEY_PATTERN = /^erp_([a-z0-9]{8})_([A-Za-z0-9_-]{43})$/;
const PREFIX_ALPHABET = "abcdefghijklmnopqrstuvwxyz0123456789";

export type ParsedIntegrationKey = { prefix: string; secret: string };
export type GeneratedIntegrationKey = ParsedIntegrationKey & { apiKey: string; hash: string };

// SHA-256 is enough: a random 256-bit secret cannot be brute-forced, and a slow hash only wastes CPU on each request (spec D11).
export const hashIntegrationSecret = (secret: string): string => createHash("sha256").update(secret).digest("hex");

const randomPrefix = (): string =>
    Array.from(randomBytes(8), (byte) => PREFIX_ALPHABET[byte % PREFIX_ALPHABET.length]).join("");

export const generateIntegrationKey = (): GeneratedIntegrationKey => {
    const prefix = randomPrefix();
    const secret = randomBytes(32).toString("base64url");
    return { prefix, secret, apiKey: `erp_${prefix}_${secret}`, hash: hashIntegrationSecret(secret) };
};

export const parseIntegrationKey = (raw: string): ParsedIntegrationKey | null => {
    const match = KEY_PATTERN.exec(raw);
    if (!match?.[1] || !match[2]) return null;
    return { prefix: match[1], secret: match[2] };
};
