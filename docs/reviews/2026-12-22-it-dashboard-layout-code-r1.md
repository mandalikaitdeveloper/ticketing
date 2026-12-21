# CODE review r1 — it-dashboard-layout (whole branch)

Reviewed: 1b42cfa2 (base origin/dev) · Reviewer: codex:gpt-6-luna medium (`codex exec -s read-only -c approval_policy=never`), exit 0 · Author gates given: web gate 0, test:ui 375, build 0, check:security PASS, check-parity --strict 0/0

```text
Verdict: REVISE

Findings:

- F1 (medium) `apps/web/src/features/ticket/dashboard/components/rows-bar-chart.tsx:22` — Chart labels are forcibly clamped to two lines, so long labels truncate instead of wrapping fully as BR17 requires. The displayed axis labels are also `aria-hidden`; the `sr-only` list preserves the text for screen readers, but not for sighted users. **Fix:** allow labels to wrap fully and size rows to fit, or provide an accessible way to reveal the complete label.

Coverage: Read the supplied BR16–BR19 and AC28–AC36 excerpts, the “Dasbor IT” UI section, all changed/new files listed in `files.txt`, and the deleted-file list. Checked chart row construction, layout, accessibility, chart component, tests, tokens, React/Recharts usage, component size, and dead code.


```

## Disposition

- F1 accepted in part. `line-clamp-2` follows the ui.md rule "wraps to a second line before it truncates"; BR17 asks only that the row shows its label. The ui.md sentence also said "shows in full", which contradicted the clamp: f44998df fixes the text. The full label stays reachable for sighted users in the bar tooltip: browser check on the scratch data, hover on row 6 of Jumlah per Kategori showed "Akun dan akses / Jumlah / 4". No code change.
