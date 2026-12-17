# L188 — Union merge shared config

Date: 2026-12-17 · Area: process · Source: execution · Status: active
Keywords: union, merge, shared, config

## Symptom

The FE integration merge (`0e7c85e`, `161685a`) resolved `sidebar.config.ts` by taking one side. It silently dropped the menu entries of S8 and S11.

## Cause

A conflict resolution that takes one side is a valid result for git, so no error appears. The entries of the other side are gone, and only an exact-list test shows it.

## Rule

When a merge conflicts in a shared config file, keep the entries of both sides, then rerun the exact-list tests.

## Guard

Flow §6.3 (`docs/ai-development-flow.md`): union-merge the shared files, then rerun the exact-list tests.

## Evidence

Fix commit `180a122`. Related: L055 (grep tests before a rename), L148 (exact-object assertions).
