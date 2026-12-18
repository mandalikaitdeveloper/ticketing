# CODE review fe r1 — ticket-multi-assignee

- Reviewed commit: `de705fc` (fe track, diff from fork `bfb1b70`)
- Reviewer: AGY 1.6.0, `gemini-4-neon-high`, `--mode plan --sandbox`, disposable worktree

## Reply

Verdict: REVISE
Summary: Core multi-assignee flows (PIC/Pendamping dialogs, `viewer_relation` IT view, detail facts, history, worklist badge/action hiding, notification labels/links, and calendar bars/summary) match the docs and plan, with zero HTTP N+1 issues [Certain]. Four medium findings remain open: the mobile queue list drops `+N` helpers, `MultiSelectForm` mispositions its chevron outside the dialog input, `MultiSelectForm` leaves remove controls active while `isLoading` (allowing a loading/403 race that wipes helpers), and `assignment-form.schema.ts` duplicates `helper_ids` contract validation locally [Certain].

Findings:
- id: F1
  severity: medium
  rule: DS-L02
  path: apps/web/src/features/ticket/components/queue/queue-rows.tsx:143
  evidence: Desktop `assignedColumns` (`queue-rows.tsx:100`) renders `assigneeWithHelpers(row.original.assignee, row.original.helpers)` (`"Budi +2"`), but the mobile list (`lg:hidden`, `queue-rows.tsx:142-145`) still renders `{row.assignee?.name ?? "–"}`. On viewports below `lg`, an assigned ticket with helpers shows `"Budi · Tinggi"` without `+2` (violates `docs/modules/ticket/assignment/ui.md:481` and AC106). `apps/web/src/test/ticket/ticket-queue.test.tsx:197-214` only asserts `screen.getByRole("table")` and misses the mobile cards.
  fix: Replace `{row.assignee?.name ?? "–"}` at `apps/web/src/features/ticket/components/queue/queue-rows.tsx:143` with `{assigneeWithHelpers(row.assignee, row.helpers)}`, and assert both desktop table cells and mobile list cards in `apps/web/src/test/ticket/ticket-queue.test.tsx`.

- id: F2
  severity: medium
  rule: DS-N05, FU03
  path: apps/web/src/components/ui/form/multi.select.tsx:122-132,162
  evidence: The chevron/spinner container at line 162 uses `className="flex items-center absolute right-3 shrink-0"`, while neither `buttonVariants` (`apps/web/src/components/ui/button.tsx:17`) nor the trigger `Button` at lines 128-131 has `relative`. Inside `AssignmentDialog`, the nearest positioned ancestor is `DialogContent` (`fixed ... p-6` at `apps/web/src/components/ui/dialog.tsx:93`), so `right-3` places the icon 12 px outside the right border of the `Pendamping` field in the dialog margin instead of inside the combobox.
  fix: Add `relative` to the trigger `Button` `className` at `multi.select.tsx:129`, or drop `absolute right-3` and let the button's `justify-between` flex layout place the icon as `SelectForm` does (`apps/web/src/components/ui/form/select.tsx:115-120`).

- id: F3
  severity: medium
  rule: FU04, FU05, DS-A02
  path: apps/web/src/components/ui/form/multi.select.tsx:85-98,127,145-154
  evidence: The trigger `Button` disables on `isLoading || disabled` (line 127), but `handleRemove` (line 96: `if (disabled) return;`), `handleSelect` (line 85: no disabled check), and the remove `<span role="button">` (line 148: `tabIndex={disabled ? -1 : 0}`, no `aria-disabled`) ignore `isLoading`. Race scenario: (1) Admin opens `Ubah Penugasan` on a ticket with saved helper Citra while `GET /api/app/persons?it_staff=true&take=100` is pending (`isLoading={true}`, `disabled={false}` at `assignment-dialog.tsx:257`). (2) User activates `"Hapus Citra"` via keyboard (`tabIndex={0}`) or click, setting `helper_ids` to `[]`. (3) The staff query then rejects with 403/500, disabling `Pendamping` and showing `"Staf IT tidak dapat dimuat."`. (4) Admin changes priority and clicks `"Simpan"`; `changedHelpers([], [citraId])` returns `[]` and silently wipes Citra even though `Pendamping` failed to load and must preserve saved helpers.
  fix: Compute `const isDisabled = isLoading || disabled;` in `MultiSelectField` and use it in `Button` (`disabled={isDisabled}`), `handleSelect` (`if (isDisabled) return;`), `handleRemove` (`if (isDisabled) return;`), and the remove `<span>` (`tabIndex={isDisabled ? -1 : 0}`, `aria-disabled={isDisabled || undefined}`). Add tests for `isLoading={true}` and the Space key (`key: " "`) in `apps/web/src/test/components/form/multi-select.test.tsx`.

- id: F4
  severity: medium
  rule: FT02, FF02
  path: apps/web/src/features/ticket/assignment-form.schema.ts:17,20-22,50-57,61-65
  evidence: Unlike `priority`, `assignee_id`, and `start_mode` (which reuse `@ticketing/shared`), `helper_ids` is re-implemented locally with hardcoded `HELPERS_MAX = 100`, `HELPER_INVALID_MESSAGE = "Pendamping tidak valid"`, `z.array(z.string())` (dropping `z.guid()`), and a copied duplicate-check `superRefine` from `packages/shared/src/ticket/ticket.schema.ts:78-86`. Changes to the shared cap, message, or format silently drift in the web form. In addition, `changedHelpers(["a", "a"], ["a", "b"])` (lines 61-65) returns `undefined` (treats the list as unchanged) when `next` contains duplicates of a saved id, because it checks `next.length === saved.length && next.every((id) => savedIds.has(id.toLowerCase()))` without deduplicating `next`.
  fix: Reuse `RequestTicketAssignSchema.shape.helper_ids.unwrap()` in `assignmentFieldsSchema` (keeping only the cross-field PIC-not-in-helpers check in `.superRefine`), read any array-item error message when passing `error` to `MultiSelectForm`, and compare deduplicated lowercase sets in `changedHelpers`.

- id: F5
  severity: low
  rule: FD03
  path: apps/web/src/features/ticket/components/assignment/assignment-dialog.tsx:109
  evidence: `if (needsStaff && isAuthError(staff.error)) throw staff.error;` suppresses both `403` and `401` when `needsStaff` is `false` (`Ubah Penugasan`), because `isAuthError` (`apps/web/src/lib/list-page.ts:14-15`) matches `401 || 403`. Only `403` (missing `ticketing:person:read`) should degrade `Pendamping` to read-only; a `401` (expired session) should still throw to the error boundary as `Tugaskan`, `Alihkan`, and `propose()` (line 191) do.
  fix: Throw when `isAuthError(staff.error) && (needsStaff || (staff.error instanceof ApiClientError && staff.error.status === 401))`.

- id: F6
  severity: low
  rule: FT05, FU05, DS-A02
  path: apps/web/src/components/ui/form/multi.select.tsx:79-81,145-154
  evidence: (1) Known-choice judgment: keeping the badge remove control as `<span role="button">` with keyboard handlers inside `<Button role="combobox">` avoids invalid nested `<button>` HTML and FU01 raw-button violations and is acceptable for this track once F3 is fixed, but ARIA treats `button` descendants as presentational so screen readers may not expose the remove buttons reliably; a follow-up should move chips outside the trigger `Button`. (2) Lines 79-81 use `React.useEffect(() => { if (!open) setSearch(""); }, [open]);` to reset local state instead of resetting in `onOpenChange` (`FT05`; compare `SelectFilter` at `apps/web/src/components/ui/form/select.tsx:250-253`).
  fix: Reset `search` in a `handleOpenChange` callback passed to `<Popover onOpenChange={handleOpenChange}>` and remove the `useEffect`. Track externalizing selected chips from the trigger `Button` as a follow-up primitive cleanup.

- id: F7
  severity: low
  rule: FQ02
  path: apps/web/src/test/ticket/assignment-dialog.test.tsx:668-724
  evidence: Two new branches in `assignment-dialog.tsx` have no test coverage: fallback labels for a saved helper who left the IT staff list (`A16`, line 105) and the `"Coba Lagi"` retry button on `staff.isError` in `Ubah Penugasan` (lines 261-262). Also `assignment-form-required.test.ts:43-67` does not cover uppercase duplicate or PIC collision.
  fix: Add a test in `assignment-dialog.test.tsx` confirming a former IT staff helper stays visible and removable, assert `directory.list` refetches on `"Coba Lagi"` in the 403/500 test, and add case-insensitive collision cases in `assignment-form-required.test.ts`.


## Dispositions (ARC)

- F1–F4 (medium) — accepted; fixed by FE.
- F5, F6 part 2, F7 (low) — accepted (cheap); fixed by FE.
- F6 part 1 (low) — follow-up: move the chips out of the trigger Button (primitive cleanup).
