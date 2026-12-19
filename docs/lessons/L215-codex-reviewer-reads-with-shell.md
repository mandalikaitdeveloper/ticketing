# L215 — Let a Codex reviewer read with shell, without git

Date: 2026-12-19 · Area: review · Source: execution · Status: active
Keywords: codex, reviewer, read-only, shell, git, sandbox, BLOCKED, prompt, cat, file paths

## Symptom

In `bugfix/ui-low-followups` the first Codex CODE round (`gpt-6-luna`, `codex exec -s read-only`) returned BLOCKED without reading a file. Rounds 2 and 4 then returned REVISE on findings that the reviewer could not check. In the sandbox `git` could not write its cache under `/tmp`, and the reviewer did not open the caller files.

## Cause

The orchestrator copied the prompt of an AGY round. Its first line forbids every shell command (L068), but Codex reads files only through shell. Later prompts named diff files and asked for `git` steps instead of the exact source paths to open.

## Rule

In a Codex reviewer prompt, allow read-only shell reads, forbid git, and list the exact files to open.

## Guard

None. The read commands that work are `cat`, `sed -n`, `rg`, and `ls`. `.agents/prompt-review.md` holds the AGY no-shell rule; no check compares the prompt with the reviewer CLI.

## Evidence

`docs/reviews/2026-12-19-ui-low-followups-code-branch-r1.md` (note on the first launch), `-r2.md`, and `-r4.md` (reviewer limitations: no file read, `git` cache failure). Round 5 got the exact paths, no `git`, and returned APPROVED (`-r5.md`).
