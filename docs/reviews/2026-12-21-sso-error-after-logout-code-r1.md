# CODE review: SSO error page after Keluar, round 1

- Stage: CODE, whole branch
- Reviewed commit: `8d15b45b` (diff `origin/dev..8d15b45b` without `docs/reviews`)
- Input: the diff, plan mini, frontend security evidence, gate output
- Reviewer: `codex:gpt-6-luna`, effort medium, `codex exec -s read-only`, `CODEX_HOME=~/.codex`

## Verdict

REVISE, 2 findings.

| # | Severity | Finding | Disposition |
|---|---|---|---|
| F1 | medium | `auth.sso.ts`: the test covers only two logins after the uncounted signed-out redirect; a real loop after the logout must still reach the breaker | Accepted. The test "does not count the SSO login of the signed-out page" now makes a third automatic login and expects `auto_login_stopped` (`29f2f6de`) |
| F2 | minor | `ui.md`: "2 attempts in 30 s" reads differently from the UI text | Accepted in part. The doc now says "stops the third automatic login inside 30 s". The UI text stays as approved by the user at the Plan stop |

Reviewer note on callers: `grep -rn "autoSsoLogin(" apps/web/src` lists `auth.bridge.ts:27`, `auth.sso.ts:150`, `use.auth.ts:37`; none passes a second argument. Typecheck is clean.
