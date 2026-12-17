# L178 — Absolute Edit rules need //

Date: 2026-12-17 · Area: tooling · Source: imported from DRP-MWSH L172 (2026-11-16) · Status: active
Keywords: allowedTools, Edit, permission, absolute, path, denied, claude, worker

## Symptom

In DRP, a follow-ups executor (`claude:sonnet`, 2026-11-16) reported "Tool Edit ditolak izin tulis" for every edit. Its rules were `Edit(/<absolute path of the worktree>/<file>)`. No file changed.

## Cause

In a Claude Code permission rule, a path that starts with one `/` is relative to the project root. An absolute path starts with `//`. `transports.md` told the orchestrator to write `Edit(/tmp/<topic>/**)`.

## Rule

In claude --allowedTools, write an absolute path rule with //; a single / is project-relative.

## Guard

`.agents/skills/orchestrator/references/transports.md` → `cli` transport, the `Edit(//tmp/<topic>/**)` line and the `//` bullet after it; section "4. Smoke tests", row 2026-11-16.

## Evidence

DRP-MWSH lesson L172: probe 2026-11-16, Claude CLI 2.1.311, `claude -p --permission-mode default`, model `sonnet`. `Edit(/tmp/…/p1.txt)` was denied; `Edit(//tmp/…/p2.txt)` was allowed. The skill lines came to Ticketing with the DRP foundation (2026-12-16). It cited the DRP id; this file gives it a Ticketing id.
