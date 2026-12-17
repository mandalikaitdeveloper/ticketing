# CODE review r1: node-env-fail-open

Reviewed commit: 766dcc2 (base a781edf) · Reviewer: Codex CLI, gpt-6-luna, effort medium, read-only · Builder: Claude Code (claude-sonnet-5-5)
Verdict: APPROVED

Summary: the change closes the fail-open default. `env.ts` refuses a missing or invalid `NODE_ENV`, and the origin guard relaxes only for `development` and `test`. Two low findings in the security record.

## Findings and dispositions

- F1 (low, S03) `docs/reviews/2026-12-17-node-env-fail-open-security.md:37`: the record says the stack is "in the error body". `error.handler.ts:53-57` logs the stack; the 500 response carries a generic message.
  Disposition: accepted. The record and the ERP report now say "stack in the server log".
- F2 (low, S25) `docs/reviews/2026-12-17-node-env-fail-open-security.md:61`: coverage A04 says n/a, but the mode sets the cookie `secure` flag.
  Disposition: accepted. A04 is now "found, closed" with the residual risk of an explicit `NODE_ENV=development`.

## Coverage block (reviewer)

No high or medium finding. A02, A04, API4 found and closed by the change. A01, A06, A07, A10 not found. Other rows n/a.
Reviewer limitations: no tests, gates, or git run (read-only).

## Lesson candidates

- envalid applies `devDefault` only when `NODE_ENV` is explicitly set. A host that omits `NODE_ENV` must set the production-required values itself.
- The local `.env.test` of a new slot needs the five dummy S3 values (CI sets them); without them the preload exits before any test.
