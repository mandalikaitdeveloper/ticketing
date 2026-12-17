# CODE review r3: it-calendar FE (dispatch 1 delta)

Date: 2026-12-17 · Reviewer: codex `gpt-6-luna`, effort medium · Reviewed commit: `c425976` · Delta: `e30c4c0..c425976` (125 lines, `apps/web`) · Previous rounds: [r1](2026-12-17-it-calendar-fe-code-r1.md), [r2](2026-12-17-it-calendar-fe-code-r2.md)

Delta content (orchestrator decisions): the URL search schema `QueryCalendarViewSchema` became `CalendarSearchSchema` in `it-calendar.labels.ts` (F005 warning gone); each bar shows the status label as visible, truncating text (DS-A05), and the AC45 test checks the visible text.

Verdict: APPROVED

Summary of the reply: no defect in the delta. The import direction stays one way, the parsing keeps its schema and defaults, and the accessible name of a bar still starts with the title and the IT Staff name. No finding.

Reply and spec: `/tmp/rbac/fe-s11/out-r3.md`, `spec-r3.md`.
