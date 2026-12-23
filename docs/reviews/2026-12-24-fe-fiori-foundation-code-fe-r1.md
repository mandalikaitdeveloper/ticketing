# CODE review r1: fe-fiori-foundation, track fe

Reviewed commit: b377488a (branch `feature/fe-fiori-foundation-fe`) · Base: 4caa6872 (fork) · Stage: CODE, per-track review (Full)
Reviewer: AGY CLI 1.6.3, model `gemini-4-neon-high` (effort high is part of the model id), `--mode plan --sandbox`, one new session per slice
Slices: S1–S8, at most 10 files each, 73 `apps/web` files plus the security evidence file. Diffs: `/tmp/fe-fiori/code-r1/review-b377488a-S<n>.diff`

Verdict: REVISE. S1, S3, S5, S8 APPROVED; S2, S4, S6, S7 REVISE. 7 medium, 7 low. Orchestrator visual check adds V1 (medium) and V2, V3 (low).

## Dispositions

Fix owner: the fe worker (Codex), one fix dispatch.

- V1 (medium, visual): accepted. `--input` and `--ring` fail 3:1 on `bg-muted/50`. New values `--input #5F8BA9`, `--ring #558DB0` (plan N5, BR1, BR2, D1). Lesson L236.
- V2 (low, visual): accepted. `clean-dialog.tsx` label `htmlFor="clean-days"` does not name input `#days`.
- V3 (low, worker note): accepted. Trailing spaces on the `DialogContent` lines of `clean-dialog.tsx`.
- S1 F1 (low): accepted. Add `destructive-text` to the palette test `SEMANTIC` list, with one guard case.
- S2 F1 (medium): accepted. Active `BranchItem` takes the light ghost hover on the dark sidebar.
- S2 F2 (medium): accepted. Checked: `command.tsx:66` wrapper is `h-9`, the input is `h-10` with an outer ring, and `Command` is `overflow-hidden`.
- S2 F3 (medium): accepted. Drawer rows compute 43.5px and 42px below `lg`; BR13 needs 44px.
- S2 F4 (low): accepted. `LeafItem` focus shows the outline and the ring.
- S2 F5 (low): accepted for the icons in files this track changed.
- S3 F1 (low): accepted. `InputForm` error border `border-destructive/25` is 1.46:1; use `border-destructive`.
- S4 F1, F2 (medium): accepted. The date clear buttons keep `opacity-70` on focus; the range clear ring sits on `bg-primary`.
- S6 F1 (medium): accepted. The "Semua log" span keeps `text-destructive` on the tint.
- S6 F2 (low): accepted. Trailing space in the `queue-filters.tsx:97` class string.
- S7 F1 (medium): accepted. "Alihkan" in the Ubah Penugasan dialog keeps `success` (AC18).
- S8 F1 (low): rejected. `git diff 84b14acd..b377488a -- apps/web` is empty, and the 73-file scope is correct. The prompt said "70 files" by an orchestrator count error.

Lessons: L236 (V1). No lesson for the other findings: single-line code slips that the fix dispatch closes.

## Reviewer reply S1

Verdict: APPROVED
Summary: Slice S1 matches D1, D2, D3, D8, D10, and D11 across all 8 files, with no high or medium defects, no out-of-scope edits, and no behavioral regressions. One low finding remains in `palette.arch.test.ts`, where the `foregroundOnTint` helper does not yet recognize the new `text-destructive-text` token.

Findings:
- id: F1
  severity: low
  rule: -
  path: apps/web/src/test/arch/palette.arch.test.ts:26
  evidence: `SEMANTIC` lists `destructive` without `destructive-text`, so `isText("text-destructive-text")` at line 28 returns `false`. For a valid class string that pairs a solid destructive base with a hover destructive tint and the new token—for example `foregroundOnTint("bg-destructive text-destructive-foreground hover:bg-destructive/10 hover:text-destructive-text")`—`own.some(isText)` is `false`, `effective()` inherits `text-destructive-foreground` into the `hover` variant, and `foregroundOnTint` falsely returns `true`.
  fix: Include `destructive-text` in `SEMANTIC` (e.g., `destructive-text|destructive`) and add a unit test case in the `the tint guard ignores class order and compares one variant at a time` block asserting `foregroundOnTint("bg-destructive text-destructive-foreground hover:bg-destructive/10 hover:text-destructive-text")` is `false`.

Coverage: Checked `/tmp/fe-fiori/code-r1/review-b377488a-S1.diff` and the full contents at `b377488a` of [styles.css](file:///Users/mandalika/Documents/Mandalika/ticketing-fe-fiori-foundation-fe/apps/web/src/styles.css), [palette.arch.test.ts](file:///Users/mandalika/Documents/Mandalika/ticketing-fe-fiori-foundation-fe/apps/web/src/test/arch/palette.arch.test.ts), [__root.tsx](file:///Users/mandalika/Documents/Mandalika/ticketing-fe-fiori-foundation-fe/apps/web/src/app/__root.tsx), [router.tsx](file:///Users/mandalika/Documents/Mandalika/ticketing-fe-fiori-foundation-fe/apps/web/src/router.tsx), [status-pill.tsx](file:///Users/mandalika/Documents/Mandalika/ticketing-fe-fiori-foundation-fe/apps/web/src/features/ticket/components/status-pill.tsx), [target-mark-pill.tsx](file:///Users/mandalika/Documents/Mandalika/ticketing-fe-fiori-foundation-fe/apps/web/src/features/ticket/components/target-mark-pill.tsx), [notification-bell.tsx](file:///Users/mandalika/Documents/Mandalika/ticketing-fe-fiori-foundation-fe/apps/web/src/features/ticket/notification/components/notification-bell.tsx), and [button.tsx](file:///Users/mandalika/Documents/Mandalika/ticketing-fe-fiori-foundation-fe/apps/web/src/components/ui/button.tsx) against [2026-12-24-fe-fiori-foundation.md](file:///Users/mandalika/Documents/Mandalika/ticketing-fe-fiori-foundation-fe/docs/plans/2026-12-24-fe-fiori-foundation.md) (BR1–BR14, AC1–AC23, D1, D2, D3, D8, D10, D11, T6–T13, N1–N4), [rules.md](file:///Users/mandalika/Documents/Mandalika/ticketing-fe-fiori-foundation-fe/.agents/skills/frontend-dev-flow/references/rules.md), [DESIGN.md](file:///Users/mandalika/Documents/Mandalika/ticketing-fe-fiori-foundation-fe/docs/DESIGN.md) (Accessibility targets, DS-A01–A05, DS-B01, DS-B05, DS-C08, DS-L08, DS-N02, DS-W02, Change Process), and [testing-policy.md](file:///Users/mandalika/Documents/Mandalika/ticketing-fe-fiori-foundation-fe/docs/conventions/testing-policy.md).
Limitations: Could not read `apps/web/src/components/ui/use-tooltip-focus-return.ts` (outside S1 and the allowed reference list) to inspect its internal focus-return logic; relied on its prop usage in `notification-bell.tsx` and the orchestrator's reported passing `typecheck` and `test:ui` gates at `b377488a`. Visual/browser verification (390/768/1280 px) and slices S2–S8 were not checked here.

## Reviewer reply S2

Verdict: REVISE
Summary: Slice S2 implements the planned D1/D10/D11 shell token, control, wording, and test changes within scope (including `sheet.tsx` via N4), but introduces three medium presentation/a11y regressions: active `BranchItem` triggers lose dark-sidebar hover overrides after switching to `Button variant="ghost"`, `CommandInput`'s outer `focus-visible:ring-2` is clipped by `<Command className="overflow-hidden">`, and mobile drawer navigation links using `py-3` with `text-[13px]`/`text-[12px]` compute below 44px (`43.5px`/`42px`).

Findings:
- id: F1
  severity: medium
  rule: DS-A01 / FU02 / BR4 (D1, D10)
  path: apps/web/src/components/layout/sidebar-nav.tsx:142-151, apps/web/src/components/layout/sidebar-nav.tsx:181-196
  evidence: Converting collapsed and expanded `BranchItem` triggers to `<Button variant="ghost">` applies `hover:bg-accent hover:text-accent-foreground` (`#CBDAE6` background, `#253E51` text). While `idleItemClass` overrides both (`hover:bg-card/[0.04] hover:text-sidebar-foreground`), neither `activeItemClass` (line 32-33) nor expanded active `BranchItem` (`active ? "text-sidebar-accent" : idleItemClass`, line 185) overrides `hover:bg-*` or `hover:text-*`. Hovering an active `BranchItem` flashes a light `#CBDAE6` background on the dark `#19293B` sidebar while `<Icon className="text-sidebar-accent">` (lines 150, 188) and open `<ChevronDown className="text-sidebar-accent">` (line 193) stay `#82ACC5` on `#CBDAE6` (~1.66:1 contrast, making the collapsed icon-only button nearly invisible; compare `sidebar.tsx:45`, which explicitly overrides `hover:bg-card/[0.04] hover:text-sidebar-foreground`).
  fix: Add dark-sidebar hover overrides for active states: add `hover:bg-sidebar-accent/20 hover:text-sidebar-accent` to `activeItemClass` (or collapsed active `BranchItem`) and `hover:bg-card/[0.04] hover:text-sidebar-accent` to active expanded `BranchItem`.

- id: F2
  severity: medium
  rule: DS-A02 / BR2 (D2)
  path: apps/web/src/components/ui/command.tsx:66-76
  evidence: `Command` (`command.tsx:19`) sets `overflow-hidden`, and `CommandInput` is its first child (e.g., `menu-search.tsx:91-92`, `CommandDialog` at `command.tsx:49`). `CommandInput`'s wrapper `div` (`command.tsx:66`) is `h-9` (36px, `items-center`), while `CommandPrimitive.Input` (`command.tsx:72`) is `h-10` (40px) and now adds `focus-visible:ring-2 focus-visible:ring-ring`. Because the 40px input extends 2px above and below the 36px wrapper and `ring-2` paints a 2px outer shadow outside the input box (`-4px..-2px` at top, `38px..40px` at bottom), the top edge of the focus ring is completely clipped by `Command`'s `overflow-hidden` (and remains clipped at `-2px..0` even in `CommandDialog`'s `h-12` override) while the bottom ring crosses `border-b` into `CommandList`.
  fix: Match the wrapper height to the input (e.g., `h-10` or `min-h-10`), keep `focus-visible:ring-0` on `CommandPrimitive.Input`, and draw an inset focus ring on the wrapper: `has-[[data-slot=command-input]:focus-visible]:ring-2 has-[[data-slot=command-input]:focus-visible]:ring-inset has-[[data-slot=command-input]:focus-visible]:ring-ring`.

- id: F3
  severity: medium
  rule: DS-L08 / BR13 (D10)
  path: apps/web/src/components/layout/sidebar-nav.tsx:85-86, apps/web/src/components/layout/sidebar-nav.tsx:183-184
  evidence: `LeafItem` (`sidebar-nav.tsx:85-86`) and expanded `BranchItem` (`sidebar-nav.tsx:183-184`) rely on `py-3 lg:py-2` with `text-[13px]` and `depth > 0 && "text-[12px]"`. With inherited Tailwind base `line-height: 1.5`, the rendered height below `lg` is `19.5px + 24px = 43.5px` at depth 0 and `18px + 24px = 42px` at depth > 0, both short of the 44px touch-target minimum required by BR13 and DS-L08.
  fix: Add `min-h-11 lg:min-h-0` to both `LeafItem` (`sidebar-nav.tsx:85`) and expanded `BranchItem` (`sidebar-nav.tsx:183`).

- id: F4
  severity: low
  rule: DS-A02 / BR2 (D2)
  path: apps/web/src/components/layout/sidebar-nav.tsx:85
  evidence: `LeafItem`'s `<Link>` adds `focus-visible:ring-2 focus-visible:ring-ring` without `outline-none` / `focus-visible:outline-none` (compare `command.tsx:72`, which pairs `outline-hidden` with `focus-visible:ring-2`). On keyboard focus, the default/base outline renders alongside the 2px ring, producing a double focus indicator.
  fix: Add `outline-none` (or `focus-visible:outline-none`) to `LeafItem`'s `<Link>` classes at `sidebar-nav.tsx:85`.

- id: F5
  severity: low
  rule: DS-A03
  path: apps/web/src/components/layout/topbar.tsx:47,62,64,107, apps/web/src/components/layout/sidebar.tsx:58,124, apps/web/src/components/layout/sidebar-nav.tsx:188,190
  evidence: DS-A03 requires `aria-hidden` on decorative icons. The diff added `aria-hidden="true"` on icons in `sidebar-nav.tsx:93,150` and `sheet.tsx:88`, but omitted it on `<Menu>` (`topbar.tsx:47`), `<PanelLeftOpen>`/`<PanelLeftClose>` (`topbar.tsx:62,64`), `<Shield>` (`topbar.tsx:107`, `sidebar.tsx:124`), `<ChevronsUpDown>` (`sidebar.tsx:58`), and expanded `BranchItem`'s `<Icon>` and `<ChevronDown>` (`sidebar-nav.tsx:188,190`).
  fix: Add `aria-hidden="true"` to those decorative icons.

Coverage: Checked `/tmp/fe-fiori/code-r1/review-b377488a-S2.diff` and full source at `b377488a` for all 9 slice files (`sidebar.tsx`, `sidebar-nav.tsx`, `topbar.tsx`, `menu-search-trigger.tsx`, `menu-search.tsx`, `sheet.tsx`, `command.tsx`, `sidebar.test.tsx`, `sidebar-nav.test.tsx`) against `docs/plans/2026-12-24-fe-fiori-foundation.md` (`## Discovery` BR1–BR14 and AC1–AC23, `## Design` D1/D2/D9/D10/D11, tasks T6–T13, notes N1–N4), `.agents/skills/frontend-dev-flow/references/rules.md`, `docs/conventions/testing-policy.md`, and cited rules in `docs/DESIGN.md` (DS-A01–A05, DS-B05, DS-C08, DS-L08, DS-N02, DS-N05, Accessibility targets).

Limitations: Did not read files outside slice S2 and the allowed reference list (notably `components/ui/button.tsx`, `components/ui/tooltip.tsx`, `components/ui/use-tooltip-focus-return.ts`, `styles.css`, and the `(application)` layout route), so I could not verify `useTooltipFocusReturn` behavior when `sidebar.tsx:43` spreads `{...tip.triggerProps}` onto `<Button>` instead of `<TooltipTrigger>` (unlike `topbar.tsx:85` and `sidebar-nav.tsx:140`), nor the mobile `SheetContent` caller classes. No tests or browser checks were run.

## Reviewer reply S3

Verdict: APPROVED
Summary: [Certain] Slice S3 implements D1 (`border-input`), D2 (full-opacity `focus-visible:ring-2 focus-visible:ring-ring`), D4 (`FormLabel` in `FileDropzone` and `InputForm`), D5 (`h-10` in `InputForm`), and D9 (`lg:text-sm` for 16px inputs below `lg`) across all 10 files with no high or medium defects. The three controls outside T8's minimum file list (`checkbox.tsx`, `switch.tsx`, `slider.tsx`) are covered by D2 under N4. One pre-existing low contrast issue remains adjacent to the changed `InputForm` border class (`border-destructive/25` on validation error).

Findings:
- id: F1
  severity: low
  rule: DS-A01, BR1
  path: apps/web/src/components/ui/form/input.tsx:79
  evidence: Pre-existing line `displayError && "border-destructive/25"` overrides the updated `border-input` on line 76 when `displayError` is set, and `InputForm` does not pass `aria-invalid` to `Input` (which uses full `aria-invalid:border-destructive`). `#C0392B` at 25% alpha on `#FFFFFF` (`bg-card`) yields ~1.46:1 contrast (below WCAG 1.4.11 3:1) and differs from `docs/DESIGN.md:570` (`border-destructive`).
  fix: Replace `border-destructive/25` with `border-destructive` (and optionally pass `aria-invalid={Boolean(displayError)}` to `Input`).

Coverage: Checked `/tmp/fe-fiori/code-r1/review-b377488a-S3.diff` (all 183 lines) and all 10 slice files in full at `b377488a`: `apps/web/src/components/ui/checkbox.tsx`, `switch.tsx`, `slider.tsx`, `input.tsx`, `input-group.tsx`, `select.tsx`, `textarea.tsx`, `file-dropzone.tsx`, `form/form-label.tsx`, and `form/input.tsx`. Checked against `docs/plans/2026-12-24-fe-fiori-foundation.md` (`## Discovery` BR1–BR14 and AC1–AC23, `## Design` D1, D2, D4, D5, D9, Tasks T6–T13, Notes N1–N4), `.agents/skills/frontend-dev-flow/references/rules.md` (FA, FT, FD, FF, FU, FS, FQ), and `docs/DESIGN.md` (front matter, Colors, Typography, Layout/DS-L08, Shapes, Components/DS-N01–N02, Form error pattern, Objects/DS-O03, Accessibility targets, DS-A01–A05).
Limitations: No test files were part of slice S3, so `docs/conventions/testing-policy.md` was not checked. Callers of `FormLabel`, `InputForm`, `Input`, `Textarea`, `InputGroup`, `SelectTrigger`, `Checkbox`, `Switch`, `Slider`, and `FileDropzone` outside S3, as well as `apps/web/src/styles.css`, were outside this slice and not opened; visual focus-ring rendering and computed browser contrast rely on the token definitions in other slices and QA inspector runs.

## Reviewer reply S4

Verdict: REVISE
Summary: Nine of the ten form wrapper files in slice S4 match Design items D1, D2, D4, D5, and D9 with no regressions. One file (`date-picker.tsx`) has two medium focus-ring contrast defects on its changed clear buttons, leaving both below the 3:1 minimum of BR2, D2, and DS-A01.

Findings:
- id: F1
  severity: medium
  rule: BR2, DS-A01, DS-A02 (Plan D2)
  path: apps/web/src/components/ui/form/date-picker.tsx:234
  evidence: The diff changes the `DateRangePickerFilter` clear button (`aria-label="Hapus rentang tanggal"`) to `focus-visible:ring-2 focus-visible:ring-ring` while keeping `opacity-70 transition-opacity hover:opacity-100` (no `focus-visible:opacity-100`). This button renders only when `isActive` is true, directly over the active trigger (`variant="default"`, `bg-primary` `#416E8B`). The contrast of `--ring` (`#5E93B4`, L=0.2654) on `--primary` (`#416E8B`, L=0.1414) is 1.65:1 at full opacity, and ~1.43:1 at `opacity-70` because CSS `opacity` dims the `box-shadow` ring too. Both fail the 3:1 focus-indicator minimum (BR2, AC2, WCAG 2.2 SC 1.4.11) and D2 ("full opacity").
  fix: Replace `focus-visible:ring-ring` with `focus-visible:ring-primary-foreground` (`#FFFFFF` on `#416E8B` = 5.49:1) and add `focus-visible:opacity-100`.
- id: F2
  severity: medium
  rule: BR2, DS-A01, DS-A02 (Plan D2)
  path: apps/web/src/components/ui/form/date-picker.tsx:97
  evidence: The diff changes the `DatePickerForm` clear button (`aria-label="Hapus tanggal"`) to `focus-visible:ring-2 focus-visible:ring-ring`, but keeps `opacity-70 transition-opacity hover:opacity-100` without `focus-visible:opacity-100`. On keyboard focus without hover, CSS `opacity: 0.7` composites the `box-shadow` ring (`#5E93B4`) over `bg-card` (`#FFFFFF`) to `#8EB3CB`, dropping contrast from 3.33:1 to 2.21:1. This violates D2 ("full opacity") and the 3:1 focus-ring target of BR2 / AC2 / DS-A01 (compare `multi.select.tsx:221`, which adds `focus-visible:opacity-100`).
  fix: Add `focus-visible:opacity-100` to the clear `<button>` class list on line 97 so `focus-visible:ring-2 focus-visible:ring-ring` renders at full opacity (3.33:1 on `bg-card`).

Coverage: Checked `/tmp/fe-fiori/code-r1/review-b377488a-S4.diff` and all 10 full files at commit `b377488a`: `apps/web/src/components/ui/form/checkbox.tsx`, `createable.combobox.tsx`, `date-picker.tsx`, `month-picker.tsx`, `month-range-picker.tsx`, `multi.select.tsx`, `radio-group.tsx`, `select.tsx`, `slider.tsx`, and `text.area.tsx`. Checked against `docs/plans/2026-12-24-fe-fiori-foundation.md` (`## Discovery` BR1–BR14 and AC1–AC23, `## Design` D1, D2, D4, D5, D9, Tasks T6–T13, Notes N1–N4), `.agents/skills/frontend-dev-flow/references/rules.md`, and `docs/DESIGN.md` (DS-A01, DS-A02, DS-T04, DS-O03, DS-L08, DS-N01–N05, DS-C01–C08, Accessibility targets).
Limitations: Did not open files outside slice S4 (`form-label.tsx`, `button.tsx`, `textarea.tsx`, `checkbox.tsx`, `radio-group.tsx`, `slider.tsx`, `styles.css`, or test files), per the slice review boundary; `FormLabel` styling (`text-xs font-semibold text-muted-foreground`, no `uppercase` or `tracking-*`) and underlying primitive focus/border/text-size rules are verified in their respective slices. Did not execute commands or browser rendering checks (read-only review; gate results reported by orchestrator).

## Reviewer reply S5

Verdict: APPROVED
Summary: [Certain] Slice S5 (commit `b377488a`) implements D4 (`TimeFieldForm` label, sentence-case dialog labels, `AC7` test), D6 (`DialogContent` `fullScreenBelowSm`, `DialogFooter` `max-sm:mt-auto`, four form dialog callers, `AC9`/`AC10` test), D7 (`useDiscardGuard`), and D8 (`CategoryAddDialog` default submit variant) without defects, regressions, or out-of-scope edits. All 9 files match T9–T12, the frontend rule catalog, and the cited `DESIGN.md` rules.

Findings: none

Coverage:
- Diff: `/tmp/fe-fiori/code-r1/review-b377488a-S5.diff` (all 252 lines).
- Slice files (read in full at `b377488a`):
  - `apps/web/src/components/ui/form/time-field.tsx` (D4, BR6, DS-T04)
  - `apps/web/src/test/components/form/form-wrapper.test.tsx` (T9, AC7, testing policy)
  - `apps/web/src/components/ui/dialog.tsx` (D6, BR8, DS-L07, DS-L08)
  - `apps/web/src/components/ui/dialog/bulk-others-dialog.tsx` (D6, BR8, D4, D8)
  - `apps/web/src/components/ui/dialog/use-discard-guard.tsx` (D7, BR9, DS-O05, DS-W04, FT01–FT09)
  - `apps/web/src/test/components/ui/dialog-full-screen.test.tsx` (T10, AC9, AC10, FQ03, testing policy)
  - `apps/web/src/features/category/components/category-add-dialog.tsx` (D4, D6, D8, BR6, BR8, BR10, AC14, AC17, DS-B01, DS-T04)
  - `apps/web/src/features/category/components/category-edit-dialog.tsx` (D4, D6, BR6, BR8, DS-B01, DS-T04)
  - `apps/web/src/features/department/components/rename-dialog.tsx` (D4, D6, BR6, BR8, DS-B01, DS-T04)
- Plan and references: `docs/plans/2026-12-24-fe-fiori-foundation.md` (`## Discovery` BR1–BR14 and AC1–AC23, `## Design` D4–D8, Tasks T6–T13, Notes N1–N4), `.agents/skills/frontend-dev-flow/references/rules.md`, `docs/DESIGN.md` (DS-T04, DS-L07, DS-L08, DS-O03, DS-O05, DS-B01, DS-B03, DS-W01–W04), and `docs/conventions/testing-policy.md`.

Limitations:
- Files outside slice S5 were not read per review rules: `apps/web/src/components/ui/form/form-label.tsx` (actual rendered classes of `FormLabel`), `apps/web/src/components/ui/dialog/dialog.confirm.tsx` (default cancel label and whether `ConfirmDialog` invokes `onOpenChange(false)` on confirm if a future caller stays mounted after `onClose`), `apps/web/src/components/ui/time-field.tsx`, and the four free-text dialog callers and tests of `useDiscardGuard`.
- No tests, typecheck, or browser/visual checks at 390 px were executed; automated gate results were taken from the orchestrator report.

## Reviewer reply S6

Verdict: REVISE
Summary: Slice S6 implements D4, D5, D6, D8, and D9 cleanly across nine of the ten files, with no regressions in form handlers, idempotency, or focus management. One medium defect remains in `clean-dialog.tsx`: the D1/BR3 `text-destructive-text` update on the "Semua log" button is overridden by `text-destructive` on its child `<span>`, leaving the label below 4.5:1 on hover.

Findings:
- id: F1
  severity: medium
  rule: BR3, D1, DS-A01
  path: apps/web/src/features/activity-log/components/clean-dialog.tsx:145-147
  evidence: Line 145 switches the `mode === "all"` button from `text-destructive` to `text-destructive-text` on `bg-destructive/5` and `hover:bg-destructive/10`, but both child spans explicitly override color — line 147 renders `<span className="block font-bold text-destructive">Semua log</span>` and line 148 renders `text-muted-foreground`. Because no text inherits line 145's `text-destructive-text`, "Semua log" still renders in `--destructive` (`#C0392B`), which has 4.41:1 contrast (< 4.5:1 WCAG 2.2 AA, per `docs/DESIGN.md:892`) on `bg-destructive/10` over `DialogContent`'s `bg-background`.
  fix: Change `text-destructive` to `text-destructive-text` on line 147 (`<span className="block font-bold text-destructive-text">Semua log</span>`).
- id: F2
  severity: low
  rule: -
  path: apps/web/src/features/ticket/components/queue/queue-filters.tsx:97
  evidence: `<DialogContent fullScreenBelowSm className="sm:max-w-lg "` leaves a trailing space inside the `className` string after removing the hand-copied `max-sm:*` classes.
  fix: Trim the trailing space to `className="sm:max-w-lg"`.

Coverage: Checked `/tmp/fe-fiori/code-r1/review-b377488a-S6.diff` and all 10 slice files in full at `b377488a` (`holiday-add-dialog.tsx`, `holiday-rename-dialog.tsx`, `holiday/components/index.tsx`, `clean-dialog.tsx`, `filter-bar.tsx`, `calendar-day-dialog.tsx`, `calendar-summary-dialog.tsx`, `queue-filters.tsx`, `ticket-fields.tsx`, `ticket-create-page.tsx`) against `docs/plans/2026-12-24-fe-fiori-foundation.md` (`## Discovery` BR1–BR14 and AC1–AC23, `## Design` D1/D4/D5/D6/D8/D9, `## Tasks` T6–T13, notes N1–N4), `.agents/skills/frontend-dev-flow/references/rules.md`, and the cited DS rules and Accessibility targets in `docs/DESIGN.md`. Skipped already accepted items V1–V3.
Limitations: Shared UI primitives (`dialog.tsx`, `input.tsx`, `input-group.tsx`, `form/*.tsx`) and test files are outside this slice and were not opened; layout interaction with `DialogContent fullScreenBelowSm`, `DialogFooter`'s `max-sm:mt-auto`, and primitive `text-base lg:text-sm` / `border-input` classes was checked against the plan specification only. No tests, builds, or visual browser checks were run.

## Reviewer reply S7

Verdict: REVISE
Summary: Slice S7 implements D4, D6, D7, and D8 cleanly across nine of the ten files, with real discard-guard coverage in `reject-dialog.test.tsx` and correct primary-action deduplication in `work-actions.ts`. One medium defect remains in `assignment-dialog.tsx`: when "Ubah Penugasan" switches to a PIC transfer ("Alihkan"), the submit button keeps `variant="success"` instead of `variant="default"`.

Findings:
- id: F1
  severity: medium
  rule: DS-B01, FU10, BR10 (D8, AC18)
  path: apps/web/src/features/ticket/components/assignment/assignment-dialog.tsx:371
  evidence: |
    In `AssignmentDialog`, lines 67 and 123–126 allow `action === "change_priority"` ("Ubah Penugasan") to replace the current PIC when `ticket.allowed_actions` includes `"reassign"`. Selecting a different staff member sets `transferring = true`, changes `confirm` to `"Alihkan"` (`copy[transferring ? "reassign" : action]`), shows `"Pilih Alihkan untuk mengganti …"` (line 307), and submits via `reassign.mutateAsync` (line 242). However, line 371 checks only `action === "change_priority"`:
    `<Button type="submit" variant={action === "change_priority" ? "success" : "default"} ...>`
    Scenario: open `AssignmentDialog` with `action="change_priority"` on a ticket with `allowed_actions: ["change_priority", "reassign"]`, then choose another PIC → the button label changes from `"Simpan"` to `"Alihkan"`, but the button stays `variant="success"` instead of `variant="default"`. This violates DS-B01 (only `"Simpan"` uses `success`), BR10, D8, and AC18 (`"Simpan"` uses `success`; `"Tugaskan"` and `"Alihkan"` use the default primary).
  fix: Change line 371 to `variant={action === "change_priority" && !transferring ? "success" : "default"}`.

Coverage:
- Diff: `/tmp/fe-fiori/code-r1/review-b377488a-S7.diff` (lines 1–676, complete).
- Plan: `docs/plans/2026-12-24-fe-fiori-foundation.md` (`## Discovery` BR1–BR14 and AC1–AC23, `## Design` D4–D8, tasks T6–T13, notes N1–N4).
- References: `.agents/skills/frontend-dev-flow/references/rules.md`, `docs/DESIGN.md` (DS-T04, DS-L07, DS-L08, DS-O03, DS-O05, DS-B01, DS-B03, DS-W04), `docs/conventions/testing-policy.md`.
- Slice files (read in full at `b377488a`): `apps/web/src/features/ticket/components/assignment/assignment-dialog.tsx`, `apps/web/src/features/ticket/components/assignment/change-type-dialog.tsx`, `apps/web/src/features/ticket/components/assignment/reject-dialog.tsx`, `apps/web/src/features/ticket/components/ticket-edit-dialog.tsx`, `apps/web/src/features/ticket/work/components/close-no-response-dialog.tsx`, `apps/web/src/features/ticket/work/components/work-text-dialog.tsx`, `apps/web/src/features/ticket/work/work-actions.ts`, `apps/web/src/test/ticket/assignment-dialog.test.tsx`, `apps/web/src/test/ticket/gaps/assignment-gaps.test.tsx`, `apps/web/src/test/ticket/reject-dialog.test.tsx`.

Limitations:
- Shared primitives outside slice S7 (`components/ui/dialog.tsx`, `components/ui/dialog/use-discard-guard.ts`, `components/ui/form/*.tsx`) and sibling test files (`work/confirm-dialogs.test.tsx`, `ticket-edit-cancel-dialogs.test.tsx`, `work/text-dialogs.test.tsx`, `work/work-actions.test.ts`) were not read, per the slice reference-file boundary; their internal behavior is assumed to match D6/D7 and is reviewed in their own slices.
- No tests, builds, or visual browser checks were run in this read-only review; gate results rely on the orchestrator report at `b377488a`.

## Reviewer reply S8

Verdict: APPROVED
Summary: All seven test files in S8 match D4, D7, D8, and T9–T12 with concrete assertions and no weakened tests or out-of-scope edits. One low finding is open in the security evidence file for a scope file-count mismatch (73 `apps/web` files recorded vs 70 total files in the reviewed track diff).

Findings:
- id: F1
  severity: low
  rule: -
  path: docs/reviews/2026-12-24-fe-fiori-foundation-fe-security.md:4
  evidence: Line 4 states `Scope: git diff 4caa6872..84b14acd -- apps/web (73 files)` and line 59 cites source commit `84b14acd`, whereas the reviewed track diff `4caa6872..b377488a` contains 70 files total (at most 69 under `apps/web` once this review file is counted). Either the recorded file count is inaccurate or `apps/web` changed after `84b14acd`.
  fix: Confirm `git diff 84b14acd..b377488a -- apps/web` is empty (or update the review if not) and correct the file count in `Scope:` to match the actual `apps/web` diff.

Coverage:
- Diff: `/tmp/fe-fiori/code-r1/review-b377488a-S8.diff` (lines 1–261, full diff).
- Plan: `docs/plans/2026-12-24-fe-fiori-foundation.md` (`## Discovery` BR1–BR14 and AC1–AC23, `## Design` D1–D12 including D4/D6/D7/D8, `## Tasks` T6–T13, notes N1–N4, `## Ownership`).
- References: `.agents/skills/frontend-dev-flow/references/rules.md` (full catalog FA/FT/FD/FF/FU/FS/FQ) and `docs/conventions/testing-policy.md` (full file).
- Slice files (read in full at `b377488a`):
  - `apps/web/src/test/category/category-page.test.tsx` (D4, AC17, T9)
  - `apps/web/src/test/department/department-rename-dialog.test.tsx` (D4, T9)
  - `apps/web/src/test/holiday/holiday-page.test.tsx` (D4, T9)
  - `apps/web/src/test/ticket/ticket-edit-cancel-dialogs.test.tsx` (D7, T11)
  - `apps/web/src/test/ticket/work/confirm-dialogs.test.tsx` (D7, T11)
  - `apps/web/src/test/ticket/work/text-dialogs.test.tsx` (D7, T11, FS10)
  - `apps/web/src/test/ticket/work/work-actions.test.ts` (D8, AC15, T12)
  - `docs/reviews/2026-12-24-fe-fiori-foundation-fe-security.md` (T13, FS01–FS11, OWASP coverage)

Limitations:
- Shell and git commands were disabled by tool rules, so `git diff 84b14acd..b377488a -- apps/web` could not be inspected to verify whether `84b14acd` is the exact parent of `b377488a` or whether `apps/web` changed after `84b14acd`.
- Production components, hooks, services, and backend routes referenced in `docs/reviews/2026-12-24-fe-fiori-foundation-fe-security.md` and exercised by the S8 test files lie outside S8 and the allowed reference list, so their implementation and symbol/permission accuracy were not cross-checked here.
- Tests and gates were not executed in this review; test pass status relies on the orchestrator's report at `b377488a`.

