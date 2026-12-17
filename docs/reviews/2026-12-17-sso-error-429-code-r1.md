# CODE review r1: sso-error-429-erp-label

Reviewed commit: 338bb6f · Reviewer: codex CLI, model gpt-6-luna, effort medium, read-only · Round: 1 of 5
Spec: `/tmp/frm-wave1/sso/spec-r1.txt` (scratch) · Diff: `git diff a781edf..338bb6f`

## Reply (verbatim, translated header kept)

Verdict: BLOCKED
Summary: The reviewer could not check the diff. Its `git` call failed in the read-only sandbox, and it read only part of the required files.

Findings:
- id: F1 · severity: - · The check stopped before the diff, the security report, the rule catalogs, and the code and test files.

Coverage: `AGENTS.md` (lines 1–150), `CLAUDE.md`, `docs/product-context.md` (lines 1–150), the plan and bug report (lines 1–150), `docs/modules/auth/api.md` (lines 1–150).
Limitations: it did not read the rest of `AGENTS.md`, `docs/modules/auth/ui.md`, the diff, the security evidence, the code and tests, the rule catalogs, the testing policy, or the OWASP block.

## Cause (author side)

The log shows `git: error: couldn't create cache file '/tmp/xcrun_db-...' (errno=Operation not permitted)`. The reviewer ran `git` although the spec said to read the saved diff file. The sandbox blocks the macOS `xcrun` cache. The reply is not a review of the code.

## Disposition

No finding to accept or reject. The round counts as unread (`.agents/prompt-review.md` → rule 8). The user chose to rerun round 1 with a no-git rule (2026-12-17).

## Attempt 2 (same SHA 338bb6f, spec forbids `git`)

Verdict: REVISE
Summary: The behavior matches decision #8 and option D. The wrapper also covers the next handler.

Findings:
- id: F1 · severity: medium · rule: E10 · path: `apps/api/src/modules/auth/sso/sso.route.ts:22`
  evidence: `return await limit(c, next)` runs the limiter and the next handler inside one `try`. A 429 thrown by `loginHandler` or `callbackHandler` would become a rate-limit redirect.
  fix: limit the `try/catch` to the limiter call.

Coverage: the saved diff, the docs, the plan and bug report, both rule catalogs, the testing policy, the route, controller, tests, limiter, error handler, helpers, label, module docs, security evidence. OWASP block: all lines n/a or not found, except A10 = F1.
Limitations: it ran no tests or gates, as instructed.

### Disposition of F1: accepted as hardening, behavior claim not reproduced

- Check: new test `GET /callback keeps a 429 that the handler throws as JSON` (spy on `completeLogin` throwing `AppError` 429). It passed on the code of 338bb6f (`/tmp/frm-wave1/sso/f1-before.log`, exit 0). Hono's `compose` catches a handler error inside `next()` and calls `onError`, so the outer `catch` never saw it. The scenario is not a bug today.
- Fix: the `try` now covers only `limit(c, async () => {})`; `await next()` runs after it. The route no longer depends on that Hono behavior. The guard test stays and passes after the change (`f1-after.log`, exit 0). API gate exit 0 (`api-gate2.log`).
- Candidate lesson: none (a hardening, not an incident).
