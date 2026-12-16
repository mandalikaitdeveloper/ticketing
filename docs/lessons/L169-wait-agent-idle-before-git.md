# L169 — Wait for an agent to stop before git commands in its worktree

Date: 2026-12-17 · Area: process · Source: execution · Status: active
Keywords: orca, worktree, git, index, merge, agent, unable

## Symptom

`git merge origin/main` in the S11 worktree failed with `fatal: Unable to write index.`, so the merge script reported a conflict that did not exist (`git merge-tree` found none).

## Cause

The S11 agent was still running git in the same worktree (review rounds 5 and 6) when the orchestrator merged. Two git processes need the same index lock.

## Rule

Run git in an agent's worktree only when the agent state is not working.

## Guard

The merge chains call `wait_idle <session>` (state not `working` in `orca agent list`) before any git command in an agent's worktree.

## Evidence

`/tmp/ticketing-waves/merge/pr117.log` (04:13:33); `/tmp/ticketing-waves/merge/chain3.sh`.
