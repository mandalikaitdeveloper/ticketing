# DESIGN review r3: fe-fiori-foundation

Reviewed commit: 5aa799ae (delta 049c96a1..5aa799ae) · Base: 240432a2 · Stage: DESIGN (platform change; `## Discovery` and `## Design` of `docs/plans/2026-12-24-fe-fiori-foundation.md`)
Reviewer: AGY CLI 1.6.3, model `gemini-4-neon-high` (effort high is part of the model id), `--mode plan --sandbox`, background timeout 40 minutes (L232)

Verdict: APPROVED. Round 2 findings F1–F4 confirmed fixed. 2 low findings, both accepted.

## Dispositions

- F1 (low): accepted. D5 limits `hover:bg-muted` to outline triggers; the active filter state keeps `bg-primary` and `hover:bg-primary/90`. Fixed in the plan commit after 5aa799ae; the PLAN review covers that delta.
- F2 (low): accepted. The D12 bullet is split into two sentences. Same commit.

Lessons: none — two wording slips, fixed at once.

## Reviewer reply

Verdict: APPROVED
Summary: All round 2 findings (F1–F4) are resolved in commit `5aa799ae` with no high or medium defects introduced in the delta: D1 restores `border-input` across field primitives and wrappers, D6 aligns `fullScreenBelowSm` with actual form-dialog DOMs via a flex column and sticky `max-sm:mt-auto` footer, D5 fixes `InputForm` / `clean-dialog` / `MultiSelectForm` heights and gates `bg-card` on inactive filter states, and D12 splits the Known Deviations list and adds `visual-alignment.md` → `### Accessibility targets`. Two low-severity polish items remain in the delta.

Findings:
- id: F1
  severity: low
  rule: DS-A01
  path: docs/plans/2026-12-24-fe-fiori-foundation.md:330-333
  evidence: D5 bullet 4 states "Hover shows `bg-muted` on every trigger", while bullet 5 gates only `bg-card` on the inactive `outline` state of `SelectFilter` (`apps/web/src/components/ui/form/select.tsx:271,279`) and `DateRangePickerFilter` (`apps/web/src/components/ui/form/date-picker.tsx:207,212`). Because active filters use `Button variant="default"` (`bg-primary text-primary-foreground hover:bg-primary/90`, `apps/web/src/components/ui/button.tsx:21`), adding `hover:bg-muted` unconditionally would render white text (`#ffffff`) on `--muted` (`#e8f0f5`) when hovering an active filter.
  fix: Specify "on every outline trigger" in bullet 4 and state in bullet 5 that `SelectFilter` and the date-range filter add `bg-card` and `hover:bg-muted` only in the inactive `outline` state (keeping `bg-primary` and `hover:bg-primary/90` when active).

- id: F2
  severity: low
  rule: STE-6
  path: docs/plans/2026-12-24-fe-fiori-foundation.md:453-454
  evidence: The procedural bullet (`Correct the row "DS-O05 no unsaved-change guard": only the create-ticket page has a guard (useBlocker); other long page forms still drop changes.`) is 22 words, exceeding the 20-word procedural sentence limit in `docs/conventions/writing-standard.md:38`.
  fix: Split into two sentences: `Correct the row "DS-O05 no unsaved-change guard". Only the create-ticket page has a guard (useBlocker); other long page forms still drop changes.`

Coverage: Checked [review-5aa799ae.diff](file:///tmp/fe-fiori/review-5aa799ae.diff) (full 107 lines), [2026-12-24-fe-fiori-foundation-design-r2.md](file:///Users/mandalika/Documents/Mandalika/ticketing/docs/reviews/2026-12-24-fe-fiori-foundation-design-r2.md) (all F1–F4 and dispositions), the changed sections of [2026-12-24-fe-fiori-foundation.md](file:///Users/mandalika/Documents/Mandalika/ticketing/docs/plans/2026-12-24-fe-fiori-foundation.md#L45-L100) ([D1/D5/D6](file:///Users/mandalika/Documents/Mandalika/ticketing/docs/plans/2026-12-24-fe-fiori-foundation.md#L255-L380), [D12](file:///Users/mandalika/Documents/Mandalika/ticketing/docs/plans/2026-12-24-fe-fiori-foundation.md#L420-L464)), [writing-standard.md](file:///Users/mandalika/Documents/Mandalika/ticketing/docs/conventions/writing-standard.md), [DESIGN.md](file:///Users/mandalika/Documents/Mandalika/ticketing/docs/DESIGN.md#L75-L115) ([Known Deviations](file:///Users/mandalika/Documents/Mandalika/ticketing/docs/DESIGN.md#L900-L990)), [visual-alignment.md](file:///Users/mandalika/Documents/Mandalika/ticketing/.agents/skills/frontend-design/references/visual-alignment.md#L60-L138), and [styles.css](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/web/src/styles.css#L1-L100). Verified code references and layout interactions against [dialog.tsx](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/web/src/components/ui/dialog.tsx), [button.tsx](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/web/src/components/ui/button.tsx), [input.tsx](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/web/src/components/ui/input.tsx), [textarea.tsx](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/web/src/components/ui/textarea.tsx), [select.tsx](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/web/src/components/ui/select.tsx#L1-L60), [form/input.tsx](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/web/src/components/ui/form/input.tsx), [form/multi.select.tsx](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/web/src/components/ui/form/multi.select.tsx#L80-L150), [form/select.tsx](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/web/src/components/ui/form/select.tsx#L250-L310), [form/date-picker.tsx](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/web/src/components/ui/form/date-picker.tsx#L180-L240), [form/createable.combobox.tsx](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/web/src/components/ui/form/createable.combobox.tsx#L80-L140), [form/month-picker.tsx](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/web/src/components/ui/form/month-picker.tsx#L1-L80), [form/month-range-picker.tsx](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/web/src/components/ui/form/month-range-picker.tsx#L80-L150), [clean-dialog.tsx](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/web/src/features/activity-log/components/clean-dialog.tsx#L1-L45) ([lines 90-225](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/web/src/features/activity-log/components/clean-dialog.tsx#L90-L225)), [assignment-dialog.tsx](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/web/src/features/ticket/components/assignment/assignment-dialog.tsx#L275-L379), [reject-dialog.tsx](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/web/src/features/ticket/components/assignment/reject-dialog.tsx), [category-add-dialog.tsx](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/web/src/features/category/components/category-add-dialog.tsx), and [queue-filters.tsx](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/web/src/features/ticket/components/queue/queue-filters.tsx#L80-L133).
Limitations: Delta review only per round-3 scope; did not re-read unchanged sections of the plan, did not run tests, gates, or shell searches, and did not inspect `calendar-day-dialog` / `calendar-summary-dialog` or the remaining unchanged form dialogs beyond the sample verified for D6.
