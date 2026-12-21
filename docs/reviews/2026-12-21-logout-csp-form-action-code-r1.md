# CODE review: logout blocked by CSP form-action, round 1

- Stage: CODE, whole branch
- Reviewed commit: `e0b2f466` (diff `c2f88697..e0b2f466` without `docs/reviews`)
- Input: the diff, plan mini `docs/plans/2026-12-21-logout-csp-form-action.md`, QA report §1, the frontend security evidence, the gate and probe output of `b1cf5441`
- Reviewer: `codex:gpt-6-luna`, effort medium, `codex exec -s read-only`, `CODEX_HOME=~/.codex`, stdin from the spec file

## Verdict

REVISE, 2 findings. The reviewer confirmed that `form-action` applies to the submit destination only, so the ERP origin is enough; the later redirects need no extra origin.

## Findings and dispositions

| # | Severity | Finding | Disposition |
|---|---|---|---|
| 1 | major | `auth.sso.ts:181`: the 10 s timer replaces the page even when a slow ERP navigation is in progress, so a working logout can end on the incomplete-logout page | Accepted. `beforeunload` (navigation start) stops the timer; the `form-action` violation listener still falls back. New test "does not cut off a slow ERP answer once the navigation has started" |
| 2 | minor | `apps/web/.env.example:13`: the comment does not say that only the production server needs `ERP_ORIGIN`, and how to pick the local value | Accepted. Comment rewritten: production only, `vite dev` has no CSP, local value is the origin of the local `ERP_OIDC_ISSUER` |

Verification boundary note: the browser logout proof runs on staging after the promote (plan T3).
