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
- **Also in scope (answer Q1).** Audit B-06, C-05, and A-03 fix DS-B01 and DS-A01 gaps. C-19
  sets 16px input text below `lg`. A-09 and A-19 move the shell controls to `Button` and
  `Tooltip`, with 44px targets below `lg`. A-06 removes text left over from the DRP foundation.
- **Non-goals.** Per-screen findings: Log Aktivitas, ticket detail layout, list cards below
  `lg`, filter `Sheet`s, dashboard, and calendar. New page guards (`useBlocker`): the create
  page already has one (`ticket-create-page.tsx:44-48`, `discard-dialog.tsx`); other page
  forms stay as they are. Dark mode. Any SAP theme file.
- **Affected.** `apps/web/src/styles.css`, `src/app/__root.tsx`, `src/components/ui/**`,
  `src/components/layout/**`, and the feature files that call the changed primitives. No
  backend, no `@ticketing/shared`, no permission key.

### Codebase findings

Exists:
- Tokens `apps/web/src/styles.css:65-75`: `--destructive #c0392b`, `--input #b8ccd9`,
  `--ring #6f9fbc`, `--sidebar-accent #6f9fbc`, `--success #167249`. No `--destructive-text`.
- `apps/web/src/app/__root.tsx:50`: `<html lang="en">`.
- Form label: 10px `uppercase font-extrabold` in `components/ui/form/{input,select,date-picker,
  multi.select,createable.combobox,checkbox,slider,text.area,time-field}.tsx` (for example
  `input.tsx:44`, `select.tsx:96`, `text.area.tsx:31`, `time-field.tsx:16`).
  `radio-group.tsx:19` uses `text-sm font-semibold`. `file-dropzone.tsx:23` (legend) and `:35`
  (the visible label in `compact` mode, used by `/ticket/new`) use `text-sm font-semibold`.
  `ticket-create-page.tsx:96` overrides the wrappers with `[&_label.block]:…`.
- Form labels outside the wrappers: `activity-log/components/clean-dialog.tsx:171` and
  `activity-log/components/filter-bar.tsx:68` (`text-[10px] font-bold uppercase tracking-wider`),
  `holiday/components/index.tsx:60` (`text-[10px] font-extrabold uppercase`),
  `assignment-dialog.tsx:332,338` and `queue/queue-filters.tsx:32` (`<legend>` in
  `text-sm font-semibold`, title case "Target Mulai (WIB)").
- Form label strings are partly title case: "Nama Kategori", "Nama Hari Libur",
  "Jenis Permintaan", "Tanggal Selesai (opsional)" (13 feature files match
  `label="[A-Z][a-z]+ [A-Z]`).
- Field triggers use `border-border` (#CBDAE6), not `border-input`: `form/input.tsx:75`,
  `form/select.tsx:111`, `form/date-picker.tsx:76`, `form/multi.select.tsx:125`.
- Every `Button variant="outline"` field trigger renders `bg-background` (`button.tsx:24`):
  `SelectForm` (`form/select.tsx:104-116`), `DatePickerForm` (`form/date-picker.tsx:72-80`),
  `MultiSelectForm` (`form/multi.select.tsx:118-126`), `EnhancedCreatableCombobox`,
  `SelectFilter`, and the date-range filter. `Input` renders `bg-card` and `h-10`
  (`components/ui/input.tsx:11`). `DialogContent` is `bg-background` too, so the outline
  triggers look flat next to the white `Input` (audit C-03).
- Heights: `InputForm` (`form/input.tsx:75`), `SelectForm`, and `DatePickerForm` are `h-9`;
  `TimeFieldForm` uses `Input`, `h-10` (`assignment-dialog.tsx:339-343`). `MultiSelectForm`
  is `min-h-[36px]` with `hover:bg-transparent` (`form/multi.select.tsx:125`).
  `clean-dialog.tsx:179,200` set `h-9`. `SelectFilter` (`form/select.tsx:271`) and the
  date-range filter (`form/date-picker.tsx:207`) switch to `variant="default"` when active. DESIGN front matter sets `control-default: 40px` and
  `control-filter: 36px` (`docs/DESIGN.md:93-94`).
- Focus: `components/ui/button.tsx:17` uses `ring-1 ring-primary/30` with `outline-none`
  (audit B-03). The field primitives use low-opacity rings: `input.tsx:12`
  (`ring-primary/20`), `textarea.tsx:10` and `select.tsx:33` (`ring-ring/50`),
  `input-group.tsx:25` (`ring-ring/50`, `ring-[3px]`). The form wrappers add
  `focus:ring-1 focus:ring-primary/40`.
- `components/ui/dialog.tsx:92`: `DialogContent` is a centered `grid` card at every width.
  Four callers copy a full-screen-below-`sm` class string by hand (`assignment-dialog.tsx:287`,
  `calendar-day-dialog.tsx:24`, `calendar-summary-dialog.tsx:38`, `queue-filters.tsx:92`).
  Their row templates differ (`grid-rows-[auto_1fr_auto]` or `[auto_minmax(0,1fr)]`).
  23 files render `DialogContent`. `clean-dialog.tsx:101` uses an unprefixed `max-w-md`.
- `ConfirmDialog` exists: `components/ui/dialog/dialog.confirm.tsx:29` (`title`,
  `confirmLabel`). `DialogContent` keeps the element that had focus at mount as the focus
  return target (`dialog.tsx:51`). A `ConfirmDialog` that mounts closed with its parent
  therefore returns focus to the wrong element.
- The create page has a page guard: `useBlocker` with `DiscardDialog` "Buang isian tiket?"
  (`ticket-create-page.tsx:44-48`, `discard-dialog.tsx`).
- Free-text dialogs without a guard: `ticket/work/components/work-text-dialog.tsx`,
  `ticket/components/assignment/reject-dialog.tsx`, `ticket/components/ticket-edit-dialog.tsx`,
  `ticket/work/components/close-no-response-dialog.tsx` (audit B-04). No dialog reads
  `isDirty` today. `work-text-dialog.tsx:41` keeps attachments in `useState<File[]>`, outside
  the form state.
- `variant="success"` on create actions: "Buat Tiket" (`ticket-create-page.tsx:107`),
  "Tambah" (`category-add-dialog.tsx:63`, `holiday-add-dialog.tsx:70`). "Simpan" of
  Ubah Penugasan uses `default` (`assignment-dialog.tsx:371`, audit C-05).
- `ticket/work/work-actions.ts:68-73`: "Masih Bermasalah" and "Tutup Tiket" can both be
  `primary: true` (audit B-06).
- Text on a destructive tint: `ticket/components/status-pill.tsx:11`,
  `ticket/components/target-mark-pill.tsx:6`, and `clean-dialog.tsx:146`
  (`bg-destructive/5`, `hover:bg-destructive/10`).
- Sidebar text below 4.5:1: `components/layout/sidebar-nav.tsx:30,44,171,211,261`,
  `sidebar.tsx:55,83,90,115`; avatar initials and role line `topbar.tsx:76,93` (audit A-02,
  A-03). The active item, the `BranchItem` (`sidebar-nav.tsx:171`), and the sidebar avatar
  initials (`sidebar.tsx:83`) all use `text-sidebar-accent` on the `/15` tint.
- `apps/web/src/test/arch/palette.arch.test.ts:57` locks `--sidebar-accent: #6f9fbc`.
  DESIGN Change Process item 1 says to update that test when a locked value changes.
- Shell controls: raw `<button>` and `title` tooltips in `topbar.tsx:36,46,51,74`,
  `sidebar.tsx:74`, `sidebar-nav.tsx:81,130,133` (audit A-09). The collapsed-rail account chip
  is named only by the initials. A collapsed `LeafItem` (`sidebar-nav.tsx:76-97`) is a `<Link>`;
  without a counter, its `title` is its only accessible name. The expanded user chip
  (`sidebar.tsx:74-96`) is a full-width row.
- Touch targets: topbar icon buttons 36px, avatar 32px, drawer links about 36px. The bell is
  `size-9` in `features/ticket/notification/components/notification-bell.tsx:53` (audit A-19).
- `components/ui/use-tooltip-focus-return.ts` closes a `Tooltip` whose trigger also opens a
  `DropdownMenu` or `Popover`.
- Input text below 16px on touch widths (audit C-19): `Input` and `Textarea` set
  `text-base md:text-sm` (`input.tsx:11`, `textarea.tsx:10`). `form/input.tsx:75` and
  `form/text.area.tsx:50` pass `text-sm`. `activity-log/components/filter-bar.tsx:43,52` and
  `clean-dialog.tsx:179,200` pass `text-xs`. `CommandInput` is at `command.tsx:66`.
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
| BR4 | Sidebar and account-menu text meet 4.5:1 with the target values: `--sidebar-accent` `#82ACC5` with the accent text kept, badge text `--sidebar`, muted `/55`, popover role line `text-muted-foreground`, topbar initials `text-secondary-foreground` | DESIGN Accessibility targets; audit A-02, A-03; answer Q5 | `styles.css`, `components/layout/**` | planned |
| BR5 | The document language is Indonesian (`lang="id"`) | WCAG 3.1.1; audit A-01 | `__root.tsx` | planned |
| BR6 | Every form label has one style: sentence case, at least 12px, no uppercase, no letter spacing | DS-T04 (user decision 2026-12-24) | `*Form` wrappers, `RadioGroupForm`, `FileDropzone` | planned |
| BR7 | An enabled field trigger looks like an enabled `Input`: `bg-card`, and 40px in a form or 36px in a filter row | DS-O03; DESIGN `control-default`, `control-filter`; audit C-03 | outline field triggers in `components/ui/form/`, filter triggers | planned |
| BR8 | A form dialog is full screen below `sm` (640px); a confirmation dialog stays a centered card | DS-L08 | `dialog.tsx`, form dialogs | planned |
| BR9 | A dialog with a dirty free-text field ignores an outside click, and asks "Buang isian?" on Escape, X, or "Batal" | DS-O05 (user decision 2026-12-24) | the four free-text dialogs | planned |
| BR10 | Among save, create, and send actions only "Simpan" uses `success`; a page or dialog has at most one primary action | DS-B01 (user decision 2026-12-24) | create and save buttons, `work-actions.ts` | planned |
| BR11 | The four deferred low findings of PR #218 are fixed | `docs/reviews/2026-12-24-fiori-responsive-rules-design-r4.md`; plan record of `2026-12-24-fiori-responsive-rules.md` | `docs/DESIGN.md`, `docs/design.rules.json`, ADR 0028, two skill files | planned |
| BR12 | Below `lg`, the text of an input, textarea, or search field is 16px | DS-L08; audit C-19 | `input.tsx`, `textarea.tsx`, `input-group.tsx`, form wrappers | planned |
| BR13 | An icon-only shell control is a `Button` or a `Link` with an accessible name and a `Tooltip`, never a `title`; below `lg` each shell touch target is 44px or more | DS-N02, DS-B05, DS-A03, DS-L08; audit A-09, A-19 | `components/layout/**`, `notification-bell.tsx` | planned |
| BR14 | Shell text names only Ticketing menus and pages: no DRP text | `docs/product-context.md`; audit A-06 | `menu-search.tsx`, `router.tsx` | planned |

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
| AC8 | BR7 | Given the assign dialog, when it opens, then PIC, "Pendamping", "Tanggal selesai", and the time field have the white field surface and one height (40px) | assign dialog | visual |
| AC9 | BR8 | Given a form dialog at 390 px, when it opens, then it fills the viewport | reject dialog | visual + UI test |
| AC10 | BR8 | Given a `ConfirmDialog` at 390 px, when it opens, then it stays a centered card | cancel ticket | visual |
| AC11 | BR9 | Given the reject dialog with typed text, when the user clicks outside, then the dialog stays open with the text | reject dialog | UI test |
| AC12 | BR9 | Given the reject dialog with typed text, when the user presses Escape, then "Buang isian?" shows; "Batal" keeps the text, "Buang" closes both | reject dialog | UI test |
| AC13 | BR9 | Given the reject dialog with no typed text, when the user presses Escape, then it closes with no question | reject dialog | UI test |
| AC14 | BR10 | Given `/ticket/new`, "Tambah Kategori", and "Tambah Hari Libur", when they show, then the submit uses the default primary, not `success` | three screens | visual |
| AC15 | BR10 | Given an own resolved ticket and a person with the reopen key and an IT close key, when the header shows, then exactly one action is primary | ticket detail | logic test |
| AC16 | BR11 | Given the four deferred findings, when the docs are read, then each is fixed and `bun run check:workflow` passes | - | command |
| AC17 | BR6 | Given the category add dialog, when it shows, then the label reads "Nama kategori", not "Nama Kategori" | `/category` | visual + UI test |
| AC18 | BR10 | Given the Ubah Penugasan dialog, when it shows, then "Simpan" uses `success`; "Tugaskan" and "Alihkan" use the default primary | assign dialog | visual |
| AC19 | BR4 | Given the topbar avatar, when it shows, then the initials reach at least 4.5:1 | any page | QA black box (inspector) |
| AC20 | BR12 | Given the reject textarea and the queue search at 390 px, when the inspector runs, then no `input-font` WARN shows | reject dialog, `/ticket/assignment` | QA black box (inspector) |
| AC21 | BR13 | Given the topbar at 390 px, when the inspector runs, then the menu, bell, and avatar targets are 44px or more, and each shows a `Tooltip` on focus | any page | QA black box (inspector) |
| AC22 | BR13 | Given the collapsed sidebar rail, when a screen reader reads the account chip and a menu item without a counter, then their names are "Akun" and the menu title | any page | UI test |
| AC23 | BR14 | Given "Cari menu", when it opens, then the hint names Ticketing menus; given an unknown URL, then the 404 offers "Ke Halaman Utama" as a `Button` link to `/` | Cari menu, 404 | visual |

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
- Q5 (design review r1, finding F4): How does the active sidebar item reach 4.5:1? → A: raise
  `--sidebar-accent` to `#82ACC5` and keep the accent text (`text-sidebar-accent`) on the active
  item, the `BranchItem`, and the sidebar avatar initials (user). Applied: BR4, D1.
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

Owner: `ARC` (Mikael Aditya N). Input: `## Discovery`,
[ADR 0028](../architecture/0028-responsive-fiori-merge.md), and `docs/DESIGN.md`
(Accessibility targets, DS-T04, DS-O05, DS-B01, DS-L08). No new ADR is needed. The change
applies decisions that ADR 0028 and DESIGN.md already record. Q1–Q5 closed every design
choice, so this section asks nothing new (`feature-design` step 2).

Approach: change each shared primitive once, and convert its callers in the same task. One
primitive group per commit keeps every screen consistent between commits.

### D1 — Tokens (BR1, BR3, BR4)

- `styles.css` light theme takes the target values: `--input #6892AE`, `--ring #5E93B4`,
  `--sidebar-accent #82ACC5`. Add `--destructive-text #B23528` with its `@theme` color entry
  (`text-destructive-text`).
- `palette.arch.test.ts` locks the new `--sidebar-accent` value. Add locks for `--input`,
  `--ring`, and `--destructive-text` (DESIGN Change Process item 1).
- Every field boundary uses `border-input`, not `border-border` or `border-border/40`. This
  covers `Input`, `Textarea`, `SelectTrigger`, `InputGroup`, every `*Form` wrapper, the month
  pickers, `SelectFilter`, and the date-range filter.
- The light `Switch` off track keeps `bg-input`. It darkens with the token (weak point 1). That
  is a gain for SC 1.4.11 and needs no extra class.
- Text on a destructive tint uses `text-destructive-text`. This covers `bg-destructive/5` and
  `bg-destructive/10` pairs: `status-pill.tsx` ("Ditolak"), `target-mark-pill.tsx`
  ("Lewat target"), and `clean-dialog.tsx:146`.
- Sidebar (answer Q5): the active item, the `BranchItem`, and the sidebar avatar initials keep
  `text-sidebar-accent`. The raised token gives them 4.63:1 on the `/15` tint.
- The counter badge uses `bg-sidebar-accent text-sidebar`. The group label, the version, and
  the role line use `text-sidebar-foreground/55`.
- Account menus: the popover role line uses `text-muted-foreground`. The topbar initials use
  `text-secondary-foreground` (A-03).

### D2 — Focus ring (BR2)

- One focus style for every control: `focus-visible:ring-2 focus-visible:ring-ring`, full
  opacity. `Button` adds `focus-visible:ring-offset-2` with the background offset color.
- Remove the low-opacity rings: `ring-primary/20` and `ring-1` in `Input`, `ring-ring/50` and
  `ring-[3px]` in `Textarea`, `SelectTrigger`, and `InputGroup`. Remove
  `focus:ring-1 focus:ring-primary/40` in the `*Form` wrappers.
- `InputGroupInput` keeps `focus-visible:ring-0`, so an `InputGroup` shows one outer ring.
- A mouse click shows no ring (`focus-visible` only).

### D3 — Document language (BR5)

- `__root.tsx`: `<html lang="id">`.

### D4 — Form label (BR6)

- One shared label part in `components/ui/form/` renders `text-xs font-semibold
  text-muted-foreground`, sentence case, no `uppercase`, no `tracking-*` (DESIGN Typography →
  "Label form"). The required mark and the error color stay as today.
- These use it: every `*Form` wrapper, the `RadioGroupForm` legend, and `FileDropzone` (the
  legend at `:23` and the visible `compact` label at `:35`).
- These direct labels take the same classes: `clean-dialog.tsx:171`, `filter-bar.tsx:68`,
  `holiday/components/index.tsx:60`, `queue-filters.tsx:32`, and the two `<legend>` of
  `assignment-dialog.tsx:332,338`.
- `ticket-create-page.tsx:96` drops its `[&_label.block]` override.
- Caller label strings change to sentence case (answer Q2). A proper name or an abbreviation
  keeps its case ("WIB", "PIC", "IT"). Example: "Target mulai (WIB)".
- The tests that query a label change in the same task. The label rows of each touched
  `docs/modules/*/ui.md` change in the records task (D12).
- Out of scope: the 10px uppercase headers inside the month-range picker panel. They are panel
  headings, not form labels.

### D5 — Field surface and height (BR7)

- Every outline field trigger uses `bg-card`, like `Input`. This covers `SelectForm`,
  `DatePickerForm`, `MultiSelectForm`, `EnhancedCreatableCombobox`, the month pickers,
  `SelectFilter`, and the date-range filter.
- A field in a form is 40px (`h-10`, DESIGN `control-default`), like `Input` and
  `TimeFieldForm`. Remove `h-9` from `InputForm` and `clean-dialog.tsx:179,200`.
  `MultiSelectForm` uses `min-h-10`.
- A trigger in a filter row stays 36px (`h-9`, `control-filter`).
- Hover shows `bg-muted` on every trigger. `MultiSelectForm` drops `hover:bg-transparent`.
  A disabled trigger keeps the disabled look.
- `SelectFilter` and the date-range filter add `bg-card` only in the inactive `outline`
  state. The active `default` state keeps `bg-primary`.
- Out of scope: the solid primary fill of `SelectFilter` with a value (audit D-10).

### D6 — Form dialog full screen below `sm` (BR8)

- `DialogContent` gets a boolean opt-in prop, `fullScreenBelowSm`. Below 640px it applies one
  layout contract:
  - The content fills the viewport: `h-dvh`, `max-h-dvh`, full width, no radius.
  - The content is a flex column (`flex flex-col`), not a grid. It stays the one scroll
    container (`overflow-y-auto`, as today).
  - `DialogFooter` stays `sticky` at the bottom (as today) and adds `max-sm:mt-auto`. So it
    sits at the bottom edge also when the body is short.
  - From `sm`, the caller's `sm:max-w-*` and the grid apply as today.
- In most form dialogs the footer sits inside `<Form>` or `<form>`. That element gets
  `max-sm:flex max-sm:flex-1 max-sm:flex-col`, so `mt-auto` works inside it. Examples:
  `reject-dialog.tsx:38-54`, `category-add-dialog.tsx:48-65`, `clean-dialog.tsx:100-220`.
- The header scrolls with the body. The footer actions stay visible at every scroll position.
- `assignment-dialog` keeps its own scroll body (`assignment-dialog.tsx:287-293`). It adds
  `max-sm:min-h-0` where the flex column needs it.
- A dialog with no footer (calendar day, calendar summary) gets the same contract. Its content
  scrolls from the top.
- These form dialogs set the prop: `bulk-others-dialog`, `clean-dialog`, `category-add-dialog`,
  `category-edit-dialog`, `department/rename-dialog`, `holiday-add-dialog`,
  `holiday-rename-dialog`, `assignment-dialog`, `change-type-dialog`, `reject-dialog`,
  `ticket-edit-dialog`, `close-no-response-dialog`, `work-text-dialog`.
- These non-form dialogs keep their earlier full-screen look through the prop:
  `calendar-day-dialog`, `calendar-summary-dialog`, `queue-filters`.
- The four hand-copied class strings go. A caller keeps only a class that the contract does not
  give, for example `max-sm:p-4` in `assignment-dialog`. The `max-sm:grid-rows-*` classes go:
  the flex column replaces them.
- `clean-dialog.tsx:101` changes `max-w-md` to `sm:max-w-md`.
- These stay centered cards (AC10): `ConfirmDialog`, `DialogAlert`, `WorkConfirmDialog`,
  `ticket-cancel-dialog`, `menu-search`, `command`, `photo-viewer-dialog`.

### D7 — Discard guard for free-text dialogs (BR9)

- One shared hook in `components/ui/dialog/` takes `dirty`, `busy`, and `onClose`. It returns
  the handlers for `Dialog` `onOpenChange`, `DialogContent` `onInteractOutside`, and the
  "Batal" button. It also returns the confirm element.
- The confirm element mounts only while it asks. So its `DialogContent` takes the focused
  element of the parent dialog as the focus return target (`dialog.tsx:51`).
- The confirm element is a `ConfirmDialog`: title "Buang isian?", a one-line description that
  the typed text is lost, the verb "Buang" (destructive), and "Batal" (DS-W04). "Batal" keeps
  the text.
- `reject-dialog`, `close-no-response-dialog`, and `ticket-edit-dialog` pass
  `form.formState.isDirty`. `work-text-dialog` passes `isDirty` or one or more attachments.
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

- "Buat Tiket" and "Tambah" (category, holiday) use the default variant.
- "Simpan" in Ubah Penugasan uses `success`. "Tugaskan" and "Alihkan" stay default (C-05).
- `workHeaderEntries` (`ticket/work/work-actions.ts`) marks at most one entry primary. The first
  primary entry wins; the others get `primary: false` (B-06).

### D9 — Touch input (BR12)

- `Input` and `Textarea` change `md:text-sm` to `lg:text-sm`. The text is then 16px below `lg`.
- `CommandInput` (`command.tsx:66`) and the `input-group` input follow the same rule.
- Remove the unprefixed `text-sm` and `text-xs` overrides, or prefix them with `lg:`:
  `form/input.tsx:75`, `form/text.area.tsx:50`, `filter-bar.tsx:43,52`,
  `clean-dialog.tsx:179,200`.

### D10 — Shell controls (BR13)

- An icon-only control becomes `Button variant="ghost" size="icon"` with a `Tooltip`. No
  `title` attribute stays.
- The expanded user chip in `sidebar.tsx:74-96` stays a full-width row: `Button variant="ghost"`
  with `w-full h-auto`. It gets a `Tooltip` only in the collapsed rail.
- A `LeafItem` stays a `<Link>`. In the collapsed rail it gets a `Tooltip` and
  `aria-label={item.title}` when it has no counter. Its icon is `aria-hidden`.
- The collapsed-rail account chip has `aria-label="Akun"`.
- A `Tooltip` on a `DropdownMenu` or `Popover` trigger uses `useTooltipFocusReturn`
  (`topbar.tsx:74`, `sidebar.tsx:74`, `sidebar-nav.tsx:130`).
- Below `lg`: the topbar icon buttons and the bell (`notification-bell.tsx:53`) are `size-11`.
  The drawer links use `py-3`. Each target is then 44px or more.

### D11 — Shell text (BR14)

- `menu-search.tsx`: hint "misalnya tiket atau kalender" (ASSUMPTION in Clarifications).
- `router.tsx` 404: action "Ke Halaman Utama", a `Button asChild` link to `/`.

### D12 — Records and deferred lows (BR11)

Deferred low findings of PR #218:

1. DS-F02: split the 30-word sentence in `docs/DESIGN.md` and its `docs/design.rules.json`
   twin.
2. ADR 0028 Mermaid label: change "header action" to "page actions in the header, finishing
   actions in the footer", as in DS-L08.
3. `.agents/skills/orchestrator/references/review-loop.md:7-9`: split the 30-word sentence.
4. `.agents/skills/branch-finish/SKILL.md:67`: change "three repo checks" to "four repo
   checks". Change "CI also runs the first two:" to "CI runs checks 1, 2, and 4:".

`docs/DESIGN.md` updates:

- Update the YAML `colors:` front matter: `input`, `ring`, `sidebar-accent`, and the new
  `destructive-text`.
- Keep `components.sidebar-item-active` on `{colors.sidebar-accent}`; the value changes with
  the token.
- Update the `Token semantik` table rows for border, input, focus, sidebar, and danger.
- Change the canonical `Status badge` snippet to `text-destructive-text` on the tint.
- Mark the Accessibility targets section as implemented.
- Remove the Known Deviation rows "DS-A01 kontras input" and "DS-A01 contrast of `--ring`".
- Remove the Known Deviation rows "DS-T04 form label" and "DS-B01 create buttons".
- Remove the two DS-N02 Known Deviation rows for the shell: "`<button>` mentah" and "`title`
  sebagai tooltip". Both list only `components/layout/` files.
- Remove the Known Deviation row "DS-O05 no dialog guard".
- Correct the row "DS-O05 no unsaved-change guard": only the create-ticket page has a guard
  (`useBlocker`); other long page forms still drop changes.

Skill updates:

- `frontend-forms/references/server-errors-and-dialogs.md`: point to the shared guard hook;
  drop "No dialog has this guard yet".
- `frontend-design/references/visual-alignment.md`: drop the "wrappers still render the old
  label" lines. Mark `### Accessibility targets` as implemented.
- `frontend-ui/references/design-tokens.md`: update the token values.

Module docs: the label rows of each touched `docs/modules/*/ui.md` change to sentence case.
