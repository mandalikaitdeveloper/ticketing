# CODE review r1: CI red after the assignee picker fix

- Stage: CODE (Bug tier, test-only diff)
- Reviewed commit: `fb45340c` (diff `ec7de0df..fb45340c`, saved as `/tmp/ci-red/review-fb45340c.diff`)
- Plan: `docs/plans/2026-12-21-ci-red-assignee-tests.md`
- Reviewer: `codex:gpt-6-luna`, effort medium, `codex exec -s read-only` (user choice at the roster question)
- Builder: `claude:sonnet` (executor), `claude:opus` (coordinator)

## Attempts

1. Two launches failed before any read: `refresh token was already used`. Cause: the session inherited a stale
   `CODEX_HOME` from an Orca account folder; the fresh login lives in `~/.codex`. Relaunched with
   `CODEX_HOME=/Users/mikaeladityan/.codex`.
2. `BLOCKED`, one finding (unread inputs): the spec asked for `AGENTS.md`, `product-context.md`, the rule catalogs, and
   six source files; luna at medium stopped after the 150-line reads of the first files. Treated as unread (L004).
   Author-side fix: four files only, with the needed schema, hook, and schema excerpts in `/tmp/ci-red/excerpts.md` (L002, L101).
3. Verdict below.

## Verdict

```
Verdict: APPROVED
Summary: Cleanup deletes helper rows, then tickets, persons, and departments in FK-safe order. UI mock matches list
response shape. Bug report matches supplied evidence; `Security:` line accurately covers test-only scope.
Findings: None.
Coverage: T1 cleanup order and row scope; GET-only side effects; T2 mock shape and behavior; assertions, .skip/.only,
any; bug report and security statement.
Limitations: Could not independently verify database behavior, test results, full schema, or security scan.
```

## Author note after the verdict

The coordinator's lesson check found L207 (delete the SSO sessions a test creates in its own hook). The spec told the
reviewer that the tests "only send GET requests", which hid that `createSessionToken` writes an `ssoSession` row per
request. The approval covers `fb45340c` only; the session cleanup goes to round 2 as a delta.

## Candidate lessons

- A reviewer spec that summarizes side effects ("GET only") can hide fixture writes; name the fixture helpers too.
- A Codex launch from an Orca session can inherit a stale `CODEX_HOME`; check `codex login status` against the home the
  user just logged in to.
