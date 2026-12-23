# FE Fiori foundation — plan

Branch: `feature/fe-fiori-foundation` (from `origin/dev` 240432a2). Tier: Full (cross-module
behavior: shared tokens and primitives change every screen). Platform change: no module folder.
Design input: [ADR 0028](../architecture/0028-responsive-fiori-merge.md) and `docs/DESIGN.md`
(PR #218), plus this `## Discovery` section.

## Discovery

### Problem and impact

- **Problem.** The UI audit of 2026-12-24 (`.design-board/ui-audit-2026-12-24/`, gitignored)
  found failures that sit in the shared tokens and primitives, not in one screen. Field
  boundaries are 1.4–1.7:1, the focus ring is about 1.5:1, and two form-label styles mix in one
  form. The document language is English, enabled fields look disabled, and free-text dialogs
  drop typed text without a question.
- **Who has it.** Every actor: Requester, IT Staff, IT Admin (`docs/product-context.md`). Screen
  reader and keyboard users have it most.
- **Outcome.** The shared layer meets the approved targets of `docs/DESIGN.md` → Accessibility
  targets, DS-T04, DS-O05 (dialog part), DS-B01, and the DS-L08 form-dialog line. Later
  per-module branches build on it.
- **Success signal.** The inspector of the `sap-fiori` skill shows no `field-boundary`,
  `lang`, or sidebar contrast FAIL at 390, 768, and 1280 px. The DS-A01 Known Deviation rows
  for these tokens are removed.
- **Also in scope (answer Q1).** Audit B-06, C-05, A-03 (DS-B01 and DS-A01 fixes), C-19
  (16px input text below `lg`), A-09 and A-19 (shell controls on `Button` + `Tooltip`, 44px
  targets below `lg`), and A-06 (text left over from the DRP foundation).
- **Non-goals.** Per-screen findings (Log Aktivitas, ticket detail layout, list cards below
  `lg`, filter `Sheet`s, dashboard, calendar). The DS-O05 page guard (`useBlocker`): DS-O05 says
  to ask the user before the first one. Dark mode. Any SAP theme file.
- **Affected.** `apps/web/src/styles.css`, `src/app/__root.tsx`, `src/components/ui/**`,
  `src/components/layout/**`, and the feature files that call the changed primitives. No
  backend, no `@ticketing/shared`, no permission key.

### Codebase findings

Exists:
- Tokens `apps/web/src/styles.css:65-75`: `--destructive #c0392b`, `--input #b8ccd9`,
  `--ring #6f9fbc`, `--sidebar-accent #6f9fbc`, `--success #167249`. No `--destructive-text`.
- `apps/web/src/app/__root.tsx:50`: `<html lang="en">`.
- Form label: 10px `uppercase font-extrabold` in `components/ui/form/{input,select,date-picker,
  multi.select,createable.combobox,checkbox,slider}.tsx` (for example `input.tsx:44`,
  `select.tsx:96`). `radio-group.tsx:19` and `file-dropzone.tsx:23` use `text-sm font-semibold`.
  `ticket-create-page.tsx:96` overrides the wrappers with `[&_label.block]:…`.
- Form label strings are partly title case: "Nama Kategori", "Nama Hari Libur",
  "Jenis Permintaan", "Tanggal Selesai (opsional)" (13 feature files match
  `label="[A-Z][a-z]+ [A-Z]`).
- Field triggers use `border-border` (#CBDAE6), not `border-input`: `form/input.tsx:75`,
  `form/select.tsx:111`, `form/date-picker.tsx:76`, `form/multi.select.tsx:125`.
- `form/date-picker.tsx:72-80` and `form/multi.select.tsx:118-126` render on `bg-background`
  (grey in a white dialog); the date trigger is `h-9`, the time field is 40 px (audit C-03).
- `components/ui/button.tsx:17`: focus is `ring-1 ring-primary/30` with `outline-none`
  (audit B-03).
- `components/ui/dialog.tsx:92`: `DialogContent` is a centered card at every width. Four
  callers copy a full-screen-below-`sm` class string by hand (for example
  `max-sm:h-dvh max-sm:max-h-dvh max-sm:rounded-none`). 23 files render `DialogContent`.
- `ConfirmDialog` exists: `components/ui/dialog/dialog.confirm.tsx:29` (`title`,
  `confirmLabel`).
- Free-text dialogs without a guard: `ticket/work/components/work-text-dialog.tsx`,
  `ticket/components/assignment/reject-dialog.tsx`, `ticket/components/ticket-edit-dialog.tsx`,
  `ticket/work/components/close-no-response-dialog.tsx` (audit B-04). No dialog reads
  `isDirty` today.
- `variant="success"` on create actions: "Buat Tiket" (`ticket-create-page.tsx:107`),
  "Tambah" (`category-add-dialog.tsx:63`, `holiday-add-dialog.tsx:70`). "Simpan" of
  Ubah Penugasan uses `default` (`assignment-dialog.tsx:371`, audit C-05).
- `ticket/work/work-actions.ts:68-73`: "Masih Bermasalah" and "Tutup Tiket" can both be
  `primary: true` (audit B-06).
- Pills with text on a destructive tint: `ticket/components/status-pill.tsx:11`,
  `ticket/components/target-mark-pill.tsx:6`.
- Sidebar text below 4.5:1: `components/layout/sidebar-nav.tsx:30,44,211,261`,
  `sidebar.tsx:55,90,115`; avatar initials and role line `topbar.tsx:76,93` (audit A-02, A-03).
- Shell controls: raw `<button>` and `title` tooltips in `topbar.tsx:36,46,51,74`,
  `sidebar.tsx:74`, `sidebar-nav.tsx:81,130,133`; the collapsed-rail account chip is named only
  by the initials (audit A-09). Topbar icon buttons are 36px, the avatar 32px, drawer links
  about 36px (audit A-19).
- Input text below 16px on touch widths: `components/ui/input-group.tsx`,
  `form/text.area.tsx` (audit C-19).
- DRP text: `components/layout/menu-search.tsx:90` ("misalnya stok atau pembelian");
  `router.tsx:20-26` (404 "Kembali ke Dashboard", a hand-styled `<Link>`) (audit A-06).
- `--input` is also the light `Switch` off track (`components/ui/switch.tsx`,
  `data-[state=unchecked]:bg-input`). Other `bg-input` uses are `dark:` only.

Reuse: `ConfirmDialog`, `Button` variants, `cn`, the dialog guard recipe of
`.agents/skills/frontend-forms/references/server-errors-and-dialogs.md`.

Not found: a shared dirty-dialog guard; a form-dialog layout prop on `DialogContent`.

Practice:
- WCAG 2.2 SC 1.4.11 Non-text Contrast: a field boundary and a focus indicator need 3:1
  against adjacent colors (https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast).
- WCAG 2.2 SC 3.1.1 Language of Page: the default human language must be programmatically
  set (https://www.w3.org/WAI/WCAG22/Understanding/language-of-page).
- WCAG 2.2 SC 2.4.7 Focus Visible (https://www.w3.org/WAI/WCAG22/Understanding/focus-visible).
- Radix Dialog: `onInteractOutside` and `onEscapeKeyDown` accept `event.preventDefault()` to
  keep the dialog open (https://www.radix-ui.com/primitives/docs/components/dialog).
- Target values and ratios: `docs/DESIGN.md` → Accessibility targets (observed with the
  script in ADR 0028 → Appendix).

Recommendation: one `fe` track, shared layer first (tokens, root, primitives), then the
feature callers, then the records. Each primitive change ships with its callers in the same
task, so no screen sits half converted between commits.

### Weak points

1. **Global visual change.** A darker `--input` also darkens the light `Switch` off track
   (`switch.tsx`). That is a gain for SC 1.4.11, but every screen with a switch looks
   different. Evidence: `data-[state=unchecked]:bg-input`.
2. **Sentence case is a text change, not only a style.** Removing `uppercase` shows the caller
   strings as written. Title-case strings such as "Nama Kategori" then break DS-T04. Changing
   them touches about 13 feature files, their tests that query by label, and the label rows in
   `docs/modules/*/ui.md`.
3. **Full screen for every dialog is wrong (resolved by Q3).** DS-L08 says a *form* dialog is full screen below
   `sm`. A `ConfirmDialog` must stay a centered card, so the primitive needs an opt-in.
4. **Branch size.** About 40 files. The risk is review load, not code risk. The plan splits it
   into one commit per primitive group.

### Business rules

| ID | Rule | Source | Enforced in | Status |
|---|---|---|---|---|
| BR1 | Every field boundary uses `--input` `#6892AE`, at least 3:1 on `card` and `background` | DESIGN Accessibility targets; WCAG 1.4.11 | `styles.css`, `*Form` wrappers, filter controls | planned |
| BR2 | A focused control shows a ring of `--ring` `#5E93B4`, 2px, visible on `card` and `background` | DESIGN Accessibility targets; WCAG 2.4.7, 1.4.11; audit B-03 | `styles.css`, `button.tsx`, field primitives | planned |
| BR3 | Text on a destructive tint uses the new `--destructive-text` `#B23528` | DESIGN Accessibility targets | `styles.css`, pills | planned |
| BR4 | Sidebar and account-menu text meet 4.5:1 with the target values (`--sidebar-accent` `#82ACC5`, badge text `--sidebar`, muted `/55`, popover role line `text-muted-foreground`) | DESIGN Accessibility targets; audit A-02, A-03 | `styles.css`, `components/layout/**` | planned |
| BR5 | The document language is Indonesian (`lang="id"`) | WCAG 3.1.1; audit A-01 | `__root.tsx` | planned |
| BR6 | Every form label has one style: sentence case, at least 12px, no uppercase, no letter spacing | DS-T04 (user decision 2026-12-24) | `*Form` wrappers, `RadioGroupForm`, `FileDropzone` | planned |
| BR7 | An enabled date-picker or multi-select field looks like the other enabled fields: `bg-card` and the same height as `SelectForm` | DS-O03; audit C-03 | `form/date-picker.tsx`, `form/multi.select.tsx` | planned |
| BR8 | A form dialog is full screen below `sm` (640px); a confirmation dialog stays a centered card | DS-L08 | `dialog.tsx`, form dialogs | planned |
| BR9 | A dialog with a dirty free-text field ignores an outside click, and asks "Buang isian?" on Escape, X, or "Batal" | DS-O05 (user decision 2026-12-24) | the four free-text dialogs | planned |
| BR10 | Among save, create, and send actions only "Simpan" uses `success`; a page or dialog has at most one primary action | DS-B01 (user decision 2026-12-24) | create and save buttons, `work-actions.ts` | planned |
| BR12 | Below `lg`, the text of an input, textarea, or search field is 16px | DS-L08; audit C-19 | `input.tsx`, `textarea.tsx`, `input-group.tsx`, form wrappers | planned |
| BR13 | Shell controls are `Button` with a `Tooltip`, never a raw `<button>` or `title`; below `lg` their touch target is 44px or more | DS-N02, DS-B05, DS-L08; audit A-09, A-19 | `components/layout/**` | planned |
| BR14 | Shell text names only Ticketing menus and pages: no DRP text | `docs/product-context.md`; audit A-06 | `menu-search.tsx`, `router.tsx` | planned |
| BR11 | The four deferred low findings of PR #218 are fixed | `docs/reviews/2026-12-24-fiori-responsive-rules-design-r4.md`; plan record of `2026-12-24-fiori-responsive-rules.md` | `docs/DESIGN.md`, `docs/design.rules.json`, ADR 0028, two skill files | planned |

### Acceptance criteria

| ID | Rule | Given / when / then | Screen | Covered by |
|---|---|---|---|---|
| AC1 | BR1 | Given `/ticket/new` at 1280 px, when the inspector runs, then no `field-boundary` FAIL shows | `/ticket/new` | QA black box (inspector) |
| AC2 | BR2 | Given any button, when it gets keyboard focus, then a 2px ring of at least 3:1 shows; on mouse click no ring shows | `/ticket` | QA black box |
| AC3 | BR3 | Given a ticket with status "Ditolak" and one past its target, when the list shows, then both pills reach at least 4.5:1 | `/ticket`, `/ticket/assignment` | QA black box (inspector) |
| AC4 | BR4 | Given the shell at 390, 768, and 1280 px, when the inspector runs, then no sidebar or account-menu contrast FAIL shows | any page | QA black box (inspector) |
| AC5 | BR5 | Given any page, when the HTML loads, then `<html lang="id">` | any | `__root` check, QA black box |
| AC6 | BR6 | Given the create-ticket page and the edit dialog, when both show, then every label has the same style and sentence case ("Jenis permintaan") | `/ticket/new`, edit dialog | visual + QA black box |
| AC7 | BR6 | Given a label in a `*Form` wrapper, when it renders, then its class list holds no `uppercase` and no `tracking-` | - | UI test |
| AC8 | BR7 | Given the assign dialog, when it opens, then "Tanggal selesai" and "Pendamping" have the white field surface and the height of PIC | assign dialog | visual |
| AC9 | BR8 | Given a form dialog at 390 px, when it opens, then it fills the viewport | reject dialog | visual + UI test |
| AC10 | BR8 | Given a `ConfirmDialog` at 390 px, when it opens, then it stays a centered card | cancel ticket | visual |
| AC11 | BR9 | Given the reject dialog with typed text, when the user clicks outside, then the dialog stays open with the text | reject dialog | UI test |
| AC12 | BR9 | Given the reject dialog with typed text, when the user presses Escape, then "Buang isian?" shows; "Batal" keeps the text, "Buang" closes both | reject dialog | UI test |
| AC13 | BR9 | Given the reject dialog with no typed text, when the user presses Escape, then it closes with no question | reject dialog | UI test |
| AC14 | BR10 | Given `/ticket/new`, "Tambah Kategori", and "Tambah Hari Libur", when they show, then the submit uses the default primary, not `success` | three screens | visual |
| AC15 | BR10 | Given an own resolved ticket and a person with the reopen key and an IT close key, when the header shows, then exactly one action is primary | ticket detail | logic test |
| AC17 | BR6 | Given the category add dialog, when it shows, then the label reads "Nama kategori", not "Nama Kategori" | `/category` | visual + UI test |
| AC18 | BR10 | Given the Ubah Penugasan dialog, when it shows, then "Simpan" uses `success`; "Tugaskan" and "Alihkan" use the default primary | assign dialog | visual |
| AC19 | BR4 | Given the topbar avatar, when it shows, then the initials reach at least 4.5:1 | any page | QA black box (inspector) |
| AC20 | BR12 | Given the reject textarea and the queue search at 390 px, when the inspector runs, then no `input-font` WARN shows | reject dialog, `/ticket/assignment` | QA black box (inspector) |
| AC21 | BR13 | Given the topbar at 390 px, when the inspector runs, then the menu, bell, and avatar targets are 44px or more, and each shows a `Tooltip` on focus | any page | QA black box (inspector) |
| AC22 | BR13 | Given the collapsed sidebar rail, when a screen reader reads the account chip, then its name is "Akun" | any page | UI test |
| AC23 | BR14 | Given "Cari menu", when it opens, then the hint names Ticketing menus; given an unknown URL, then the 404 offers "Ke Halaman Utama" as a `Button` link to `/` | Cari menu, 404 | visual |
| AC16 | BR11 | Given the four deferred findings, when the docs are read, then each is fixed and `bun run check:workflow` passes | - | command |

QA scope: report needed: black box AC1–AC23, white box BR1–BR14.

### Coverage

| # | Category | Status | Source |
|---|---|---|---|
| C1 | Problem and outcome | Clear | audit 2026-12-24; DESIGN Accessibility targets |
| C2 | Actors, permissions, scope | N/A | No permission or scope change; all actors see the change |
| C3 | Scope and non-goals | Clear | Problem and impact; answers Q1, Q2 |
| C4 | Rules and examples | Clear | BR1–BR14, AC1–AC23 |
| C5 | Data, lifecycle, delete strategy | N/A | No data change |
| C6 | States and transitions | N/A | No status change |
| C7 | UX flow and list mode | Clear | Answer Q3; no list mode change |
| C8 | Edge, failure, and abuse cases | Clear | AC13 (clean dialog), AC10 (confirm stays card); no abuse surface |
| C9 | Integrations and background work | N/A | None |
| C10 | Non-functional, privacy, compliance | Clear | WCAG 2.2 AA targets in DESIGN |
| C11 | Impact on modules and the contract | Clear | Codebase findings; no contract change |
| C12 | Terminology | Clear | "Buang isian?" from DS-O05 |
| C13 | Completion signal | Clear | Answer Q4; AC1–AC23 map to a test, a visual check, or the inspector |

### Clarifications

### Session 2026-12-24

- Q1: Which extra audit findings join this branch? → A: B-06, C-05, A-03, C-19, A-09 + A-19,
  and A-06 (user). Applied: BR4, BR10, BR12–BR14, AC18–AC23.
- Q2: Change the title-case label strings to sentence case in this branch? → A: yes, all of
  them, with the tests and the `ui.md` label rows (user). Applied: BR6, AC17.
- Q3: How does `DialogContent` know a form dialog? → A: an opt-in prop on the form dialogs; the
  four hand-copied class strings go; `ConfirmDialog` and alert dialogs stay centered cards
  (user). Applied: BR8, AC9, AC10.
- Q4: May QA run the `sap-fiori` inspector with minted sessions on the scratch database
  `ticketing_uiaudit` (390, 768, 1280 px, before and after)? → A: yes; no Playwright test is
  committed (user). Applied: C13; evidence goes to `.design-board/`.
- ASSUMPTION: the A-06 wording is the audit text: Cari menu hint "misalnya tiket atau
  kalender", 404 action "Ke Halaman Utama" → applies unless the start bundle changes it.
- ASSUMPTION: the "Buang isian?" `ConfirmDialog` uses the DS-W04 buttons: the action verb
  "Buang" and "Batal" ("Batal" keeps the text) → applies unless the start bundle changes it.

### Ready

Ready: 2026-12-24, user (Mikael Aditya N, SA) — the Definition of Ready holds
(`feature-discovery` step 7). No PRD row: a platform change has no module row.

SA hand-off note: self-review done against `feature-discovery/references/coverage.md` §2 and
§4. No open question for `ARC`. Screens change, but no module `ui.md` holds these shared
primitives; the design goes into `## Design` of this plan, and the label rows of each touched
`docs/modules/*/ui.md` change with the label task (answer Q2).

## Design

Owner: `ARC` (Mikael Aditya N). Input: `## Discovery`, [ADR 0028](../architecture/0028-responsive-fiori-merge.md),
`docs/DESIGN.md` → Accessibility targets, DS-T04, DS-O05, DS-B01, DS-L08. No new ADR: the change
applies decisions that ADR 0028 and DESIGN.md already record. Design choices: none left open
after Q1–Q4, so no design question batch (`feature-design` step 2).

Approach: change each shared primitive once, and convert its callers in the same task. One
primitive group per commit keeps every screen consistent between commits.

### D1 — Tokens (BR1–BR4)

- `styles.css` light theme takes the target values of DESIGN → Accessibility targets:
  `--input #6892AE`, `--ring #5E93B4`, `--sidebar-accent #82ACC5`, and the new
  `--destructive-text #B23528` with its `@theme` color entry (`text-destructive-text`).
- Field triggers use `border-input`, not `border-border`: the `*Form` wrappers, the
  `Input`, `Textarea`, `Select`, `input-group`, date-picker, multi-select, month pickers, and
  the filter controls that render a field boundary.
- The light `Switch` off track keeps `bg-input`. It darkens with the token (weak point 1); the
  result is a gain for SC 1.4.11 and needs no extra class.
- Text on a destructive tint uses `text-destructive-text`: `status-pill.tsx` ("Ditolak"),
  `target-mark-pill.tsx` ("Lewat target"), and every other `bg-destructive/10` text pair.
- Shell: active item text `text-sidebar-foreground` with the accent bar and icon; counter badge
  `bg-sidebar-accent text-sidebar`; group label, version, and role line
  `text-sidebar-foreground/55`; popover role line `text-muted-foreground`; avatar initials
  `text-secondary-foreground` (A-03). The canonical sidebar pattern in DESIGN.md changes with
  it (records task).

### D2 — Focus ring (BR2)

- `Button` focus: `focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2`
  with the background offset color. No ring on a mouse click (`focus-visible` only).
- Field primitives drop the local `focus:ring-1 focus:ring-primary/40` and use the same
  `focus-visible` ring, so every focus looks the same.

### D3 — Document language (BR5)

- `__root.tsx`: `<html lang="id">`.

### D4 — Form label (BR6)

- One shared label part in `components/ui/form/` renders `text-xs font-semibold
  text-muted-foreground`, sentence case, no `uppercase`, no `tracking-*` (DESIGN Typography →
  "Label form"). Every `*Form` wrapper, the `RadioGroupForm` legend, and `FileDropzone` use it.
  The required mark and the error color stay as today.
- `ticket-create-page.tsx:96` drops its `[&_label.block]` override.
- Caller label strings change to sentence case (answer Q2). A proper name keeps its case
  ("WIB", "PIC", "IT"). The tests that query a label and the label rows of each touched
  `docs/modules/*/ui.md` change in the same task.
- Out of scope: the 10px uppercase headers inside the month-range picker panel. They are panel
  headings, not form labels (DS-T04 covers form labels only).

### D5 — Field surface and height (BR7)

- The date-picker and multi-select triggers use `bg-card` and the height of `SelectForm`.
  Hover keeps the `bg-muted` cue of the other fields. A disabled trigger keeps the disabled
  look, so "enabled looks disabled" cannot return.

### D6 — Form dialog full screen below `sm` (BR8)

- `DialogContent` gets a boolean opt-in prop, `fullScreenBelowSm`. Below 640px it fills the
  viewport (`h-dvh`, no radius, no side margin) and keeps the sticky footer. From `sm` the
  caller's `sm:max-w-*` applies as today.
- Every form dialog sets it: `bulk-others-dialog`, `clean-dialog`, `category-add-dialog`,
  `category-edit-dialog`, `department/rename-dialog`, `holiday-add-dialog`,
  `holiday-rename-dialog`, `assignment-dialog`, `change-type-dialog`, `reject-dialog`,
  `ticket-edit-dialog`, `close-no-response-dialog`, `work-text-dialog`.
- The hand-copied class strings go: `assignment-dialog`, `calendar-day-dialog`,
  `calendar-summary-dialog`, `queue-filters`. The last three are not form dialogs, but already
  full screen by an earlier design; they keep that look through the prop.
- `ConfirmDialog`, `AlertDialog`, `menu-search`, `command`, `photo-viewer-dialog`, and
  `ticket-cancel-dialog` stay centered cards (AC10).

### D7 — Discard guard for free-text dialogs (BR9)

- One shared hook in `components/ui/dialog/` takes `dirty`, `busy`, and `onClose`. It
  returns the handlers for `Dialog` `onOpenChange`, `DialogContent` `onInteractOutside`, and
  the "Batal" button, plus the `ConfirmDialog` element. The four dialogs (`reject-dialog`,
  `work-text-dialog`, `close-no-response-dialog`, `ticket-edit-dialog`) pass
  `form.formState.isDirty`.
- The `ConfirmDialog` says "Buang isian?", a one-line description that the typed text is
  lost, the verb "Buang" (destructive variant), and "Batal" (DS-W04; Clarifications).
- While `busy`, nothing closes, as today.

```mermaid
stateDiagram-v2
    [*] --> Open
    Open --> Closed: Escape, X, or Batal, and not dirty
    Open --> Open: outside click while dirty (ignored)
    Open --> Closed: outside click, not dirty
    Open --> Asking: Escape, X, or Batal, and dirty
    Asking --> Open: Batal (text kept)
    Asking --> Closed: Buang (text dropped)
    Closed --> [*]
```

### D8 — Button emphasis (BR10)

- "Buat Tiket", "Tambah" (category, holiday) use the default variant. "Simpan" in Ubah
  Penugasan uses `success`; "Tugaskan" and "Alihkan" stay default (C-05).
- `workHeaderEntries` (`ticket/work/work-actions.ts`) marks at most one entry primary: the
  first primary entry wins, the others become `primary: false` (B-06).

### D9 — Touch input and shell controls (BR12, BR13)

- `Input`, `Textarea`, the `input-group` input, and the `Command` search input use
  `max-lg:text-base` (16px below `lg`). From `lg` the current size stays.
- Shell controls in `topbar.tsx`, `sidebar.tsx`, and `sidebar-nav.tsx` become
  `Button variant="ghost" size="icon"` with a `Tooltip`; no `title` attribute. Below `lg` the
  topbar icon buttons are `size-11`, the drawer links `py-3` (44px). The collapsed-rail account
  chip has `aria-label="Akun"`.

### D10 — Shell text (BR14)

- `menu-search.tsx`: hint "misalnya tiket atau kalender" (ASSUMPTION in Clarifications).
- `router.tsx` 404: action "Ke Halaman Utama", a `Button asChild` link to `/`.

### D11 — Deferred low docs findings (BR11)

1. DS-F02: split the 30-word sentence in `docs/DESIGN.md` and its `docs/design.rules.json`
   twin.
2. ADR 0028 Mermaid label: "header action" → "page actions in the header, finishing actions in
   the footer", as in DS-L08.
3. `.agents/skills/orchestrator/references/review-loop.md:7-9`: split the 30-word sentence.
4. `.agents/skills/branch-finish/SKILL.md` §2 lead-in: "three repo checks" → "four".

### D12 — Records

- DESIGN.md: remove the DS-A01 Known Deviation rows for these tokens and the DS-T04 row; mark
  the Accessibility targets as implemented; update the canonical sidebar pattern and the
  `form-label` front-matter token; remove the "No dialog has this guard yet" Known Deviation of
  DS-O05 (dialog part only; the page guard stays open).
- `frontend-forms` → `server-errors-and-dialogs.md`: point to the shared guard hook.
- `frontend-design` → `visual-alignment.md`: drop the "wrappers still render the old label"
  lines.
