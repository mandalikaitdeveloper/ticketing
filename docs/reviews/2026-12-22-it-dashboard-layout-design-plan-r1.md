# DESIGN+PLAN review r1 — it-dashboard-layout

Reviewed: 5eba3962 · Reviewer: codex:gpt-6-luna medium (`codex exec -s read-only -c approval_policy=never`), exit 0

```text
Verdict: REVISE  
Findings:  
F1 (high) `dashboard-README.md:141` — AC30 and AC31 do not match BR17’s per-chart scaling and zero-row behavior. AC30’s status values are 7, 11, 7, 1, but its status chart has seven rows; AC31 says every status is zero, while BR17 requires a label and “0” for each zero row. Add concrete values for all seven statuses in AC30, and specify that the remaining rows show their labels and zero in that scenario.  
F2 (high) `dashboard-README.md:142` — AC33 maps to T2 verification, but it does not verify the click behavior required by BR18. Add a UI or integration verification that clicking a staff name opens the BR7 queue with that person’s `assignee_id`, and include it in the matching task’s Verification.  
F3 (medium) `ui.md:85` — The charts row does not define per-card loading, empty, or error states. It also omits the fields driving count charts (`status`, `priority`, category label/count) and resolution rows (`priority`, `ticket_count`, `average_minutes`). Name those fields and define each chart’s states.  
F4 (medium) `ui.md:86` — The shared data-time row applies only to lists and the average tile, leaving the four S7 charts’ loading/error and `generated_at` presentation unclear. Define those states per chart or explicitly reference the existing S7 state rules.  
F5 (medium) `2026-12-22-it-dashboard-layout.md:30` — T3’s Verification does not cover chart values and labels, empty/error states, or the new ticket-open tile’s sum and IT Staff hint. Add UI assertions for those behaviors and map their ACs to the task.  
F6 (medium) `2026-12-22-it-dashboard-layout.md:18` — Recharts is described as needing `react-is`, but T1 does not verify the dependency tree or the installed shadcn Chart implementation. Verify compatible versions and peers, and confirm the component’s accessibility and dependencies.  
F7 (low) `2026-12-22-it-dashboard-layout.md:44` — The T3 verification mentions “color” but does not verify non-color value communication for stacked workload segments. Assert the segment labels or an equivalent accessible text representation.  
F8 (low) `2026-12-22-it-dashboard-layout.md:27` — The frontend change also touches `apps/web/src/test/setup.ts`, yet ownership only covers it under the FE track; the QA browser evidence is scratch-only. Add a browser-check owner and verification for interaction and accessibility evidence, or clarify the existing QA task covers both.  
Coverage: `/tmp/itdash/dp-r1/2026-12-22-it-dashboard-layout.md`, `/tmp/itdash/dp-r1/design.diff`, `/tmp/itdash/dp-r1/dashboard-README.md` (BR16–19, AC28–34, session 2026-12-22). ∎
```

## Dispositions (fix commit 2ee78cac)

- F1 accepted in part: AC30 now lists all 7 status counts (total 37, axis 11, Baru 7/11). AC31 already named the 7 rows; its text is now explicit.
- F2 accepted: AC35 (staff name opens the queue with `assignee_id`), mapped to T3.
- F3, F4 accepted: one ui.md row per chart with its fields and endpoint; the data time and the States row now cover each chart.
- F5 accepted: T3 Verification lists AC28, AC30, AC33 to AC36 and the per-chart states. AC36 added for the Tiket Terbuka tile.
- F6 accepted: T1 checks the installed `recharts` and `react-is` versions and the chart component props.
- F7 accepted: the value text row names both workload parts; T3 asserts the text.
- F8 accepted: T6 covers the staff-name click, a tooltip, and keyboard focus in the browser.
