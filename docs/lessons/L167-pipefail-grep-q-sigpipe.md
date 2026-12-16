# L167 — Do not pipe a long output into grep -q under pipefail

Date: 2026-12-17 · Area: shell · Source: execution · Status: active
Keywords: pipefail, grep, sigpipe, 141, bash, script, gh

## Symptom

The orchestrator merge script reported "real failure" for a Docker Hub pull error, although `gh run view <run> --log-failed | grep -q toomanyrequests` matched in an interactive shell. A debug run showed `PIPESTATUS` `141 0`.

## Cause

The script ran with `set -o pipefail`. `grep -q` exits at the first match and closes the pipe, so `gh` got SIGPIPE (141), and pipefail made the whole pipeline fail.

## Rule

Under set -o pipefail, store the output in a variable, then grep the variable.

## Guard

none yet: the rule applies to scratch scripts under `/tmp/`; the fixed script stores the log in a variable and greps the variable.

## Evidence

`/tmp/ticketing-waves/merge/merge-pr.sh` (scratch), chain runs of 2026-12-17 03:38 to 03:44 that stopped at PR #106 with rc=4.
