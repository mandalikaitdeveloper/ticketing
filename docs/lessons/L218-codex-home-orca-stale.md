# L218 — Check CODEX_HOME before a Codex reviewer launch from Orca

Date: 2026-12-20 · Area: tooling · Source: review · Status: active
Keywords: codex, CODEX_HOME, orca, refresh token, login, reviewer

## Symptom

Two `codex exec` reviewer launches failed before any read: `Your access token could not be refreshed because your refresh token was already used.` A fresh `codex login` by the user did not help.

## Cause

The Claude session runs in an Orca terminal that exports `CODEX_HOME` to an Orca account folder. The fresh login wrote `~/.codex/auth.json`, so `codex exec` kept the stale token.

## Rule

When codex reports a used refresh token, launch it with the CODEX_HOME of the fresh login.

## Guard

None yet. Fold candidate: the Codex reviewer row of `orchestrator/references/transports.md`.

## Evidence

`docs/reviews/2026-12-21-ci-red-assignee-tests-code-branch-r1.md` (Attempts).
