# L168 — Write orchestrator loops over word lists in bash scripts

Date: 2026-12-17 · Area: shell · Source: execution · Status: active
Keywords: zsh, word

## Symptom

A zsh `for s in "topic 6 7" ...; do set -- $s; ...` loop passed the whole string as one argument. `createdb` made four databases named like `ticketing_ticket_reply_attachment 6 7_be`, and `orca worktree create` refused the branch name.

## Cause

zsh does not split an unquoted parameter into words (no `SH_WORD_SPLIT`), unlike bash. The Bash tool of this environment runs zsh.

## Rule

Run loops that split a string into words in a bash script, never in a zsh command.

## Guard

Track setup runs `/tmp/ticketing-waves/setup-track.sh`, a bash script with positional arguments. The four wrong databases were checked by name and dropped.

## Evidence

Orchestrator session of 2026-12-17 (W3 setup); `psql -l` showed the four names before `dropdb`.
