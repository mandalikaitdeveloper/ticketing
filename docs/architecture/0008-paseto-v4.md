# 0008 paseto 4 for the session tokens

Status: Accepted (2026-11-19) · Plan: [2026-11-19-paseto-v4](../plans/2026-11-19-paseto-v4.md)

## Context

The DRP session uses a PASETO v3.local access token and a refresh token (ADR 0007, `docs/modules/auth/api.md`).
`apps/api/src/lib/paseto.ts` is the only module that imports `paseto`. Version 4 removes the
`V3.encrypt` and `V3.decrypt` API: a token operation now comes from a `LocalProtocol` built with
capability factories from `paseto/v3/local`, and the key is an HKDF `CryptoKey`.

A probe (plan → Discovery → Codebase findings) showed that paseto 3.1.4 and paseto 4.0.1 read
each other's v3.local tokens with the same key. Both implement the PASETO v3.local
specification, so the token format does not change.

## Decision

1. Use `paseto` 4.0.1, protocol v3.local. Do not move to v4.local in this change: a new version
   would end every live session (plan BR1).
2. Build one protocol object in `paseto.ts`:
   `new LocalProtocol(EncryptFactory, DecryptFactory)` from `paseto/v3/local`.
3. Import `PASETO_LOCAL_KEY` once, as a non-extractable HKDF `CryptoKey` with the `deriveBits`
   usage, and wrap it with `LocalKeyFromCryptoKey`. Keep the import in one memoized promise in
   `paseto.ts`, so the first token operation imports the key and later operations reuse it. No
   top-level `await`, so importing the module stays synchronous for tests and scripts.
4. Keep `exp` explicit: `encryptAccess` and `encryptRefresh` compute it from the TTL env values,
   as today, and never pass `expiresIn`. The library default lifetime (3,600 s) is never used
   (plan BR3). Keep the default `addIssuedAt` (tokens from 3.1.4 already carry `iat`).
5. Keep the decrypt defaults: `exp` required, no `clockTolerance`, no `maxTokenAge`. Keep the
   `type` check in `decryptAccess` and `decryptRefresh` (plan BR4).
6. Keep the public functions of `paseto.ts` (`encryptAccess`, `encryptRefresh`, `decryptAccess`,
   `decryptRefresh`, `newJti`) and their types, so no caller changes. Build the four token
   functions in one factory that takes a 64-hex key; the public functions are that factory bound
   to `PASETO_LOCAL_KEY`. The local and CI test keys differ, so a fixture needs its own key.
7. Prove plan BR1 with a fixture: access and refresh token strings that paseto 3.1.4 produced
   with a fixed test-only key and an `exp` far in the future, decrypted by the factory bound to
   that key. The fixture key protects nothing: it exists only in the test.

## Consequences

- No caller, contract, cookie, or session change. A rollback to 3.1.4 still reads the tokens
  that 4.0.1 issued (plan BR6).
- `src/test/middleware/rate.limit.test.ts` stops importing `paseto` directly: it builds its
  expired token through the paseto 4 API with a `now` in the past.
- The fixture test pins the v3.local format. A future change of protocol version must replace
  the fixture on purpose.

## Revisit when

- DRP moves to v4.local or to public tokens.
- `paseto` changes the v3.local behavior or the key adapter in a later major.
