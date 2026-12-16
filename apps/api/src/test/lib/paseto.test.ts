import { describe, expect, test } from "bun:test";
import { randomBytes } from "node:crypto";
import { env } from "../../config/env.js";
import { createTokenCodec } from "../../lib/paseto.js";

// Tokens that paseto 3.1.4 produced (plan 2026-11-19-paseto-v4 N1). The key exists only for this test and
// protects nothing. They prove that tokens issued before the paseto 4 deploy stay readable (BR1).
const FIXTURE_KEY = "94164930f8646ccf95a68ee03e1196061afe469b94e181f6829ccaa0fdd33d91";
const V3_1_4_ACCESS = "v3.local.0_fSYM_8Vhzvj9H0VbJZzDc0ns83nV7YEZ7g0B7rA31P7-6FpzJXyjOhSwD8NpvVtmkZqvM5KSnML3Kh_uRuzeUm5CFmyzokm074WSzVoFIQUvZYCj6aGdsz-osDtrT7CCnJr_thN23PdA0ywu8yASER7xXV1JEo5WzYYb00Xtx52rQUVlfZSF3HDUkieFLYsPUTMUA8Tn31vEhcf091cZYrFz3KX9jA0QreKRB0qMcQZHLDhwwtK6BMAcPX9bh9yMnUaQDcUyg9FuKLHIjctWhrO6cUvoIjxikH65ZO5oACXRgvoPWH5fe689kQ5AE88izUO1ABM5AkbpEu6_tnzpWmq0YjM3EicOTdw0MepUaTAs1xr7iOf8AAfUx0O8Uy1huzfBjL9nZLs7LKFHpJAZt_1A";
const V3_1_4_REFRESH = "v3.local.EZNeKdGxXZv4VidWQo8DZ3DD1764s_hPQfQjhPvlbVrtAEywSey0Uct86SqgbzmmDB353oTEzbqwoLlhBAs9KQE_XxaaD-S-mu1fQU2AeiS9OUXKmw6_ueWOuH4_CY4VpepHv9Z2OL1haFtKtgXl05WEDobrveddxm3mNb-RkA9e9uZktMv7db-hSCYgxHZXTQt3f3cWIB8j0un0YtPAxrpFfxdMbeCG5BZErGYOVHVAnZqhn4fZAAPnkKzkpe8RwzkHZqB-U8iGV6yU4wR9ttEBNxsjffFT1R9-VintTuhKqLTe";
const V3_1_4_EXPIRED_ACCESS = "v3.local.vhVVtZnKMmDGLcnz5aseh359nkmKkdXDRDxt5zAc8wiWvBKWzdJmYAlOFm3tGXw6g0fXGipR6PluRDP6WdJm6yMmeuyFhRnB2XI-CZnhStZ_ezUAUBy-5Ui8LequxdVi5Bj7LPp3DgosqdSbqIQoocxQPAlZpZYaNxBiGpIZe1vM9Who-TsGce1RmVXSMPghLth6hk5mtp9wBeo8xgtqpyKiA0TUzMe6CgLKLBokJOAWA9CVwIRsKzVMwBQgdMBDEZ33iJIiI8f0vhPbWhah8iiLKxp2ksqIHWUzA7EwCY-KV1H9mYcdniHHotC_mBo3BfaHYJGnwGabRg3vWrvmiHZL7xp6ObVwVHrMwyzt6uLvs1WS5o8FcuqfqlvE99Zdo94BgYyQHrU6bRGlqKPG0hmUeg";

// Decrypted claims also carry `exp` and `iat`; the public claim types leave them out.
const expOf = (claims: object): number => new Date((claims as { exp?: string }).exp ?? "").getTime();

const codec = createTokenCodec(FIXTURE_KEY);
const otherCodec = createTokenCodec(randomBytes(32).toString("hex"));

describe("tokens issued by paseto 3.1.4 (BR1)", () => {
    test("an access token still decrypts with the same claims (AC1)", async () => {
        const claims = await codec.decryptAccess(V3_1_4_ACCESS);

        expect(claims as object).toEqual({
            sub: "fixture-sub", role: "ops/staff", perms: ["drp:activity-log:read"], is_system: false,
            email: "fixture@test.local", fid: "fixture-session", type: "access",
            exp: "2099-12-31T00:00:00.000Z", iat: "2026-11-19T03:51:18.916Z",
        });
    });

    test("a refresh token still decrypts with the same claims (AC2)", async () => {
        const claims = await codec.decryptRefresh(V3_1_4_REFRESH);

        expect(claims).toMatchObject({ sub: "fixture-sub", jti: "fixture-jti", fid: "fixture-session", type: "refresh" });
    });

    test("an expired token is rejected (AC3)", async () => {
        await expect(codec.decryptAccess(V3_1_4_EXPIRED_ACCESS)).rejects.toMatchObject({ code: "ERR_PASETO_CLAIM_VALIDATION" });
    });
});

describe("tokens issued by the current code", () => {
    test("an access token carries exactly the session claims (AC4)", async () => {
        const token = await codec.encryptAccess({
            sub: "s-1", role: "ops/staff", perms: ["ticketing:integration:read"], is_system: false, email: "a@test.local", fid: "f-1",
        });

        const claims = await codec.decryptAccess(token);

        expect(Object.keys(claims).sort()).toEqual(["email", "exp", "fid", "iat", "is_system", "perms", "role", "sub", "type"]);
    });

    test("exp is now plus the access TTL, not a library default (AC5)", async () => {
        const before = Date.now();

        const claims = await codec.decryptAccess(await codec.encryptAccess({
            sub: "s-1", role: "", perms: [], is_system: false, email: "a@test.local", fid: "f-1",
        }));

        const expected = before + env.ACCESS_TOKEN_TTL_SEC * 1000;
        expect(Math.abs(expOf(claims) - expected)).toBeLessThan(5_000);
    });

    test("exp of a refresh token is now plus the refresh TTL (AC5)", async () => {
        const before = Date.now();

        const claims = await codec.decryptRefresh(await codec.encryptRefresh({ sub: "s-1", jti: "j-1", fid: "f-1" }));

        const expected = before + env.REFRESH_TOKEN_TTL_SEC * 1000;
        expect(Math.abs(expOf(claims) - expected)).toBeLessThan(5_000);
    });
});

describe("token type and integrity (BR4, BR5)", () => {
    test("a refresh token is not accepted as an access token, and the reverse (AC6)", async () => {
        await expect(codec.decryptAccess(V3_1_4_REFRESH)).rejects.toThrow("Not an access token");
        await expect(codec.decryptRefresh(V3_1_4_ACCESS)).rejects.toThrow("Not a refresh token");
    });

    // Every case is an authentication or format failure of the token itself, never a claim check.
    test.each([
        ["another key", () => otherCodec.decryptAccess(V3_1_4_ACCESS)],
        ["one changed character", () => codec.decryptAccess(`${V3_1_4_ACCESS.slice(0, 20)}${V3_1_4_ACCESS[20] === "A" ? "B" : "A"}${V3_1_4_ACCESS.slice(21)}`)],
        ["another version", () => codec.decryptAccess(V3_1_4_ACCESS.replace("v3.local.", "v4.local."))],
        ["another purpose", () => codec.decryptAccess(V3_1_4_ACCESS.replace("v3.local.", "v3.public."))],
    ])("a token with %s is rejected (AC7)", async (_case, decrypt) => {
        await expect(decrypt()).rejects.toMatchObject({ code: "ERR_PASETO_INVALID_TOKEN" });
    });
});
