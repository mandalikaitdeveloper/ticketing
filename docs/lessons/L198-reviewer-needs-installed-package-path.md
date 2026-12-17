# L198 — Reviewer needs installed package path

Date: 2026-12-17 · Area: review · Source: review · Status: active
Keywords: reviewer, needs, installed, package, path

## Symptom

A reviewer worktree had no `node_modules`. It could not check a claim about the installed `archunit` source.

## Cause

A new worktree runs no `bun install`. The reviewer is read-only and cannot install.

## Rule

Give a reviewer without node_modules the bun store path of the main checkout for package claims.

## Guard

Line in `.agents/skills/lessons-learned/references/review-lessons.md` → Slices and reads.

## Evidence

minimatch advisory review, 2026-12-17.
