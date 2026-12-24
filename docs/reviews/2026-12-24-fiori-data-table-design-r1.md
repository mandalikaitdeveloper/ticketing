# DESIGN review r1: fiori-data-table

Reviewed commit: 40e29e97 · Base: 4c3717e7 · Stage: DESIGN (`## Discovery` and `## Design` of `docs/plans/2026-12-24-fiori-data-table.md`, and the five `ui.md` sections "Fiori DataTable (2026-12-24)")
Reviewer: AGY CLI 1.6.4, model `gemini-4-neon-high` (effort high in the model id), `--mode plan --sandbox`, background

Verdict: REVISE. 6 medium, 3 low. F1–F9 accepted. Fixed in the next commit.

## Dispositions

- F1 (medium): accepted. G4 now says the persistence effect removes a saved pin on a pop-in column on the first load (`data.tsx:312-319`); AC16 already checks "not pinned".
- F2 (medium): accepted. G2 and Per screen add `justify-end` to the Target flex rows of Tiket Saya and Antrean Saya; T13 and T14 check it.
- F3 (medium): accepted. `meta.date` does not change `white-space`; the queue keeps its `whitespace-normal` cell class (T7). The "no visual change" claim is gone; Penugasan is in the density table and its thresholds are measured again at 12 px (G7, T15).
- F4 (medium): accepted. G6 lists an accessor for every pop-in column, forbids a `block` wrapper in a pop-in cell (Kategori Urutan drops `block text-right`), and Kategori and Hari Libur get title-case `meta.label` values.
- F5 (medium): accepted. Kategori name wraps and its row buttons get `flex-wrap`; Log Aktivitas "Deskripsi" gets `whitespace-normal`; AC6 and N3 add a 300-character description and a 60-character email.
- F6 (medium): accepted. G3 now calls `markFocusReturn` before the `isConnected` check and marks the remounted trigger before the focus; T8 checks no open tooltip after pin and after Escape.
- F7 (low): accepted. `department/ui.md` says the name inherits the 12 px cell size.
- F8 (low): accepted. Hari Libur is unpaged too; C13 lists AC1–AC16; the `Tooltip` imports are at `queue-rows.tsx:8-9`.
- F9 (low): accepted. `frontend-design/references/list-and-table.md:111` joins the skill lines (the reviewer cited `:123`; the DS-G03 line is at `:111`).

Candidate lessons: none new. F2–F5 are caller details the first design draft missed; the existing rule "read the code path before you cite it" (L175) covers them.

## Reviewer reply

Verdict: REVISE
Summary: Six medium design gaps contradict the current `DataTable` and caller source code and would break pop-in rendering, right alignment, text wrapping, pin persistence, or tooltip focus behavior if implemented as written. Revise `## Discovery`, `## Design`, and the affected `ui.md` deltas before creating the task list.

Findings:
- id: F1
  severity: medium
  rule: -
  path: /tmp/fiori-data-table/review/plan-40e29e97.md:240
  evidence: G4 states "the pinning normalizer drops its id from the table state. A saved pin on it stays in storage but has no effect." In `apps/web/src/components/ui/table/data.tsx:312-319`, the persistence effect writes `normalizedPinning` back through `setPinning` (which writes `localStorage` in `use-column-pinning.ts:96-105`), keeping only saved ids where `!rendered.has(id)`. Because a pop-in column id (e.g. `"email"` on Log Aktivitas) is still in `leafIds`, dropping it in `normalizePinning` immediately erases it from `localStorage` on mount.
  fix: Either update G4 to state that the normalizer cleans non-pinnable pop-in ids out of saved pins on load, or specify excluding non-pinnable ids from the `rendered` filter in `data.tsx:312-319` if preserving them in storage is required.

- id: F2
  severity: medium
  rule: DS-G03
  path: /tmp/fiori-data-table/review/plan-40e29e97.md:238
  evidence: G2 relies on `ColumnMeta.date` setting right alignment on the header and `<td>` (as `align: "end"`), and `Per screen` (`:250-251`) lists no cell layout update for `Target` in Tiket Saya or Antrean Saya. Both callers render `Target` inside flex containers without `justify-end`: `apps/web/src/features/ticket/components/table/columns.tsx:35` (`<span className="flex flex-wrap items-center gap-2 whitespace-normal">`) and `apps/web/src/features/ticket/work/components/worklist/worklist-rows.tsx:68` (`<div className="flex flex-wrap items-center gap-2 whitespace-normal">`). `text-right` on `<td>` does not right-align flex items (compare `queue-rows.tsx:120`, which explicitly sets `justify-end`), violating BR4 and AC10.
  fix: Specify adding `justify-end` to the `Target` flex wrappers in `ticket/components/table/columns.tsx` and `ticket/work/components/worklist/worklist-rows.tsx` in `## Design` → `Per screen`.

- id: F3
  severity: medium
  rule: DS-L08
  path: /tmp/fiori-data-table/review/plan-40e29e97.md:256
  evidence: `Per screen` (`:256`) says for Penugasan Tiket: "the local `dateColumnMeta` becomes `date: true`; no visual change", and `:74` restricts `queue-rows.tsx` to "(date option only)". In `apps/web/src/features/ticket/components/queue/queue-rows.tsx:104-107`, `dateColumnMeta` also sets `getCellClassName: () => "whitespace-normal tabular-nums"`, and `created` (`Dibuat`, `:116`) has no inner `whitespace-normal` wrapper—it relies on `dateColumnMeta` to override `data-table-grid.tsx:104`'s `whitespace-nowrap` so `<QueueDate>` wraps between date and time. Because G2 does not include `whitespace-normal`, replacing `dateColumnMeta` with `meta: { date: true }` breaks wrapping on `Dibuat`. In addition, G1 grows Penugasan Tiket's headers (`10px font-black` -> `12px font-bold`) and body/pop-in text (`11px` -> `12px`), contradicting "no visual change", yet Penugasan Tiket is omitted from `Density before and after` (`:287-302`) and its thresholds (`835`/`1100` in `queue-rows.tsx:27-29`, measured at 10/11 px) are excluded from G7 re-measurement.
  fix: Either have `meta.date` apply `whitespace-normal` (or explicitly keep `whitespace-normal` on `Dibuat`), drop the "no visual change" claim for Penugasan Tiket, include it in `Density before and after`, and include `queue-rows.tsx` thresholds in the G7 12 px CDP check.

- id: F4
  severity: medium
  rule: FU09
  path: /tmp/fiori-data-table/review/plan-40e29e97.md:250
  evidence: `data-table-grid.tsx:84-90` omits a pop-in column whenever `cell.getValue()` is `null`, `undefined`, or `""`, and reads `meta?.label` before `header` (as do `column-settings.tsx:61` and `column-pin-control.tsx:21`). `## Design` → `Per screen` (`:250-253`) specifies accessors only for Tiket Saya's `Jenis` and `Prioritas`, omitting five other pop-in columns that have no `accessorKey`/`accessorFn` today: Tiket Saya `updated` (`ticket/components/table/columns.tsx:39`), Antrean Saya `requester`, `priority`, and `updated` (`worklist-rows.tsx:76,89,93`), and Kategori `sort_order` (`category/components/table/columns.tsx:27-31`). Furthermore, Kategori's `sort_order` cell (`:30`) renders `<span className="block text-right text-sm tabular-nums">`, where `block text-right` forces the value onto a new right-aligned line inside `<dd className="inline">` (`data-table-grid.tsx:128-131`), breaking AC4 and `docs/modules/category/ui.md`, and Kategori (`:21,28,34,44`) and Hari Libur (`holiday/components/table/columns.tsx:17,23,29`) define ALL-CAPS `meta.label` values (`"URUTAN"`, `"KATEGORI"`, `"TANGGAL"`, etc.) that override string headers unless updated or removed.
  fix: In `## Design` → `Per screen`, require accessors (`accessorKey`/`accessorFn`) on every pop-in column across Tiket Saya, Antrean Saya, and Kategori; remove `block text-right` (and adjust inline sizing) from Kategori's `sort_order` cell since `meta.align: "end"` handles cell right-alignment; and specify replacing or removing the ALL-CAPS `meta.label` values in Kategori and Hari Libur so pop-in labels, "Kolom", and pin tooltips use title case (A3, AC4).

- id: F5
  severity: medium
  rule: DS-L08
  path: /tmp/fiori-data-table/review/plan-40e29e97.md:252
  evidence: `data-table-grid.tsx:104` sets `whitespace-nowrap` on every body `<td>`, and G1 keeps it. Under AC6 (`:155`), a 100-character category name at 768 px and 1024 px must wrap with no sideways scroll, yet `category/components/table/columns.tsx:24` renders `<span className="text-sm font-bold text-foreground">` without `whitespace-normal` (and `:49` renders row buttons in `flex justify-end gap-2` without `flex-wrap`); neither `plan-40e29e97.md:253` nor `docs/modules/category/ui.md` (`design-r1-modules.diff:1-27`) specifies wrapping for Kategori. Similarly, `activity-log/components/table/columns.tsx:52` renders `Deskripsi` with `className="line-clamp-2 max-w-md text-xs text-muted-foreground"`; because `line-clamp-2` does not override inherited `white-space: nowrap`, a long description stays single-line up to `max-w-md` (448 px) and, alongside `Waktu`, exceeds the 668 px container at 768/1024 px, violating BR1.
  fix: Add wrapping rules to `## Design` → `Per screen` and `docs/modules/category/ui.md` for Kategori (`name` with `whitespace-normal wrap-anywhere`, and `flex-wrap` on row actions if needed at 768 px) and for Log Aktivitas (`whitespace-normal` on `description`), and include a long Log Aktivitas description in AC6.

- id: F6
  severity: medium
  rule: DS-B05
  path: /tmp/fiori-data-table/review/plan-40e29e97.md:239
  evidence: G3 specifies wrapping `ColumnPinControl`'s trigger with `Tooltip` and `useTooltipFocusReturn` "as the queue row menu does (`queue-rows.tsx:52-60`)". Unlike `queue-rows.tsx`, pinning or unpinning a column switches `ColumnHeader` between `<Reorder.Item as="th">` and `<th>` (`data-table-grid.tsx:167`) and moves the header across start/center/end groups (`:214-219`), unmounting the old `ColumnPinControl` and mounting a new instance with a fresh `returning.current = false` (`use-tooltip-focus-return.ts:11`). When `column-pin-control.tsx:40-44` runs `onCloseAutoFocus` and calls `.focus()` on the newly mounted trigger, Radix opens its tooltip and leaves it stuck open (reintroducing the QA r4 issue `use-tooltip-focus-return.ts:3-7` was built to fix). On Escape (`isConnected === true`), `markFocusReturn()` must also run before the early return at `column-pin-control.tsx:40`.
  fix: Specify in G3 how focus-return suppression survives the header remount on pin/unpin (e.g. a ref/state owned by `DataTableGrid` or a shared module/table marker checked by the newly mounted `ColumnPinControl` on initial focus) and call `markFocusReturn()` before the `isConnected` early return.

- id: F7
  severity: low
  rule: -
  path: /tmp/fiori-data-table/review/design-r1-modules.diff:37
  evidence: The `docs/modules/department/ui.md` delta states "12 px headers (bold uppercase) and 12 px cells; the name keeps its own size". In `apps/web/src/features/department/components/table/columns.tsx:16`, the department name renders `<div className="font-semibold">` with no font-size class; it inherits `<td>` (`11px` today -> `12px` after G1), while `plan-40e29e97.md:255` specifies "text only" (no change to `department/components/table/columns.tsx`).
  fix: Change `docs/modules/department/ui.md` to state that the department name inherits the 12 px cell size (or, if 14 px `text-sm` is intended to match other identifiers, add that change explicitly to `plan-40e29e97.md:255` and `department/ui.md`).

- id: F8
  severity: low
  rule: -
  path: /tmp/fiori-data-table/review/plan-40e29e97.md:108
  evidence: Three factual mismatches in `## Discovery`: (1) `:108` says "Kategori unpaged (one page of all rows), the other six paged", whereas Hari Libur is also unpaged (`apps/web/src/features/holiday/components/index.tsx:102` sets `showPagination={false}`; `docs/modules/holiday/ui.md:72` states "The list has no pager"); (2) Coverage `C13` (`:190`) lists `AC1–AC15` and omits `AC16` added from D1; (3) `:94` cites `queue-rows.tsx:28` for the `Tooltip` and `useTooltipFocusReturn` imports, which are at `queue-rows.tsx:8-9`.
  fix: Update `:108` to "Kategori and Hari Libur unpaged (one page of all rows), the other five paged", update `C13` to `AC1–AC16`, and correct `:94` to `queue-rows.tsx:8-9`.

- id: F9
  severity: low
  rule: DS-G03
  path: /tmp/fiori-data-table/review/plan-40e29e97.md:278
  evidence: `Docs and rules` lists `frontend-design/SKILL.md:91` for the DS-G03 alignment update, but omits the matching DS-G03 alignment bullet in `.agents/skills/frontend-design/references/list-and-table.md:123` ("Left-align text, codes, and status. Right-align numbers and amounts (DS-T02).").
  fix: Add `.agents/skills/frontend-design/references/list-and-table.md:123` to the skill-sync list in `Docs and rules` so the reference stays aligned with `DESIGN.md` DS-G03 and `frontend-design/SKILL.md:91`.

Coverage: Checked `/tmp/fiori-data-table/review/plan-40e29e97.md` (`## Discovery`, `## Design`, BR1–BR9, AC1–AC16, C1–C13, G1–G7, `Per screen`, `Docs and rules`, `Density before and after`, `SOP decisions`) and `/tmp/fiori-data-table/review/design-r1-modules.diff` (all five `ui.md` deltas); `AGENTS.md`, `docs/DESIGN.md`, `docs/design.rules.json`, and `.agents/skills/frontend-dev-flow/references/rules.md`; shared table source (`data.tsx`, `data-table-grid.tsx`, `column-settings.tsx`, `column-pin-control.tsx`, `column-pinning.ts`, `use-column-pinning.ts`, `table-features.ts`, `data-table-pagination.tsx`, `sortable.tsx`, `tooltip.tsx`, `use-tooltip-focus-return.ts`, `button.tsx`); all seven caller components and column files (`category`, `holiday`, `department`, `activity-log`, `ticket`, `ticket/work`, `ticket/assignment` queue); the five existing module `ui.md` files (plus `ticket/assignment/ui.md`); and the cited skill files (`frontend-ui/SKILL.md`, `references/data-table.md`, `references/design-tokens.md`, `frontend-design/SKILL.md`, `references/visual-alignment.md`, `references/list-and-table.md`).
Limitations: Could not run a repository-wide search/CodeGraph query to independently verify whether any additional `DataTable` caller exists beyond the seven listed in `Codebase findings`, nor run tests/CDP measurements, because shell and non-file-view tools are disallowed by RULE 0.
