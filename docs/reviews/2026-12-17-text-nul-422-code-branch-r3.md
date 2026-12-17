# CODE review: bugfix/text-nul-500, delta beefa09..13fa3a3, round 3

Reviewer: Codex CLI, gpt-6-luna, effort medium, `codex exec -s read-only`, new session. Builder: claude:claude-sonnet-5-5. Stage: CODE, delta of 8 files (L002): the SSO claim fix (T4, auth BR13) that closes QA Q1 at the user's request. Binding rows named in the spec (L199): `docs/modules/auth/README.md` BR13.

## Reply of the reviewer (as received)

Verdict: APPROVED

Summary: [Certain] `IdTokenClaimsSchema` enforces BR13, and the callback passes its parsed values to `startSession`. The division upsert therefore receives the stripped value; registered permission keys are filtered before any write.

Findings: none.

Coverage / Limitations: Read the specified diff, schema, callback, tests, BR13, QA rows, and security review. The claims search found no other `tokens.claims()` path; `id_token` is the encoded token. I did not run tests. The added cases match BB15–BB17, and each exercises behavior the previous schema would have accepted or sent to a failing write.

## Outcome

APPROVED, no finding. Reviewed commit `13fa3a3`.

## Candidate lessons

None.
