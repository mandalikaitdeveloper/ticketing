# L189 — Sidebar entry exact list tests

Date: 2026-12-17 · Area: frontend · Source: verify · Status: active
Keywords: sidebar, entry, exact, list, tests

## Symptom

A new sidebar entry made `navigation-search`, `use.navigation`, `menu-search`, and `sidebar.permissions` fail.

## Cause

These tests assert the full list of entries. The plan did not list them as files of the task.

## Rule

A new sidebar entry changes four exact-list tests; update them in the same task.

## Guard

Checklist line in `.agents/skills/frontend-route/SKILL.md` names the four tests.

## Evidence

FE takeover runs S8, S9, and S11, 2026-12-17. Related: L055, L060.
