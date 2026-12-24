# L243 — Check the width ACs before a threshold decision

Date: 2026-12-25 · Area: process · Source: browser · Status: active
Keywords: threshold, pop-in, popInThreshold, acceptance criteria, width, measure, decision, AskUserQuestion

## Symptom

QA black box (fiori-data-table). AC3, AC4, AC14, and AC16 failed: Log Aktivitas and Kategori stayed in full mode at 768 and 1024 px. The user had approved the thresholds in decision D3.

## Cause

The orchestrator asked D3 with the measured minimum widths and the provisional thresholds only. It did not compare the thresholds with the container widths that the ACs name (668 px at 768 and 1024 px). A threshold under the container width keeps every column in the header, so the pop-in that the ACs require never showed.

## Rule

Before you ask or set a width threshold, check it against every AC that names a width.

## Guard

Plan `2026-12-24-fiori-data-table.md` → `## Discovery` Observed and Clarifications D4 list the container width per viewport. Tests `category-page.test.tsx` and `activity-log-page.test.tsx` stub a 668 px container and expect the pop-in line. Skill line: none yet.

## Evidence

QA decision D4 (2026-12-25); fix commit in the plan ledger row `QA D4 fix`.
