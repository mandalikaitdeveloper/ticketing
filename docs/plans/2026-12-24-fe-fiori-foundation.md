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
| BR1 | Every field boundary uses `--input` `#5F8BA9`, at least 3:1 on `card`, `background`, and `muted` (see N5) | DESIGN Accessibility targets; WCAG 1.4.11 | `styles.css`, `*Form` wrappers, filter controls | planned |
| BR2 | A focused control shows a ring of `--ring` `#558DB0`, 2px, at least 3:1 on `card`, `background`, and `muted` (see N5) | DESIGN Accessibility targets; WCAG 2.4.7, 1.4.11; audit B-03 | `styles.css`, `button.tsx`, field primitives | planned |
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

- `styles.css` light theme takes the target values: `--input #5F8BA9`, `--ring #558DB0` (N5),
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
- Hover shows `bg-muted` on every outline trigger. `MultiSelectForm` drops
  `hover:bg-transparent`.
  A disabled trigger keeps the disabled look.
- `SelectFilter` and the date-range filter add `bg-card` and `hover:bg-muted` only in the
  inactive `outline` state. The active `default` state keeps `bg-primary` and
  `hover:bg-primary/90`.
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
- Correct the row "DS-O05 no unsaved-change guard". Only the create-ticket page has a guard
  (`useBlocker`); other long page forms still drop changes.

Skill updates:

- `frontend-forms/references/server-errors-and-dialogs.md`: point to the shared guard hook;
  drop "No dialog has this guard yet".
- `frontend-design/references/visual-alignment.md`: drop the "wrappers still render the old
  label" lines. Mark `### Accessibility targets` as implemented.
- `frontend-ui/references/design-tokens.md`: update the token values.

Module docs: the label rows of each touched `docs/modules/*/ui.md` change to sentence case.

## Change brief

The shared web layer (tokens, root document, form wrappers, dialog primitive, shell) moves to
the approved targets of `docs/DESIGN.md` and ADR 0028. Input: `## Discovery` (BR1–BR14,
AC1–AC23) and `## Design` (D1–D12) of this file. One `fe` track builds it; no backend, no
`@ticketing/shared`, no permission key, so no contract lock (flow §6.2 step 1: no schema change).
Non-goals: see `## Discovery` → Problem and impact.

## Per position

Hand-off order: SA → ARC → FE → ARC (records) → QA. `BE` is `n/a`: the change has no backend.

| Position | Holder | Tasks | Done when | Hand-off to |
|---|---|---|---|---|
| SA | Mikael Aditya N | T1–T3 | Ready stop passed (2026-12-24); SA hand-off note in `## Discovery` → Ready | ARC (Mikael Aditya N) |
| ARC | Mikael Aditya N | T4–T5, T15–T16 | Start bundle approved, `self-review ARC` row, approved plan commit as hand-off SHA. Records: DESIGN.md, skills, `ui.md` label rows, deferred lows | FE (Mikael Aditya N); after T16: QA (Mikael Aditya N) |
| FE | Mikael Aditya N | T6–T14 | `fe` tasks in the ledger, affected tests and web type check green, security evidence file, track merged into `feature/fe-fiori-foundation` | ARC (Mikael Aditya N) for records |
| QA | Mikael Aditya N | T17–T20 | CODE branch review `APPROVED`, QA report PASS, no open high or medium finding, sign-off | User (end stop) |

The full gate (`frontend-verify`) runs once on the final commit in `branch-finish` §2, in the QA
holder's session (flow §1 principle 8). It is not a task.

## Tasks

| # | Track | Owner | Layer | Files | REQUIRED SKILL | Rules | Verification | Depends |
|---|---|---|---|---|---|---|---|---|
| T1 | docs | SA | discovery | this plan → `## Discovery` | `feature-discovery` | – | Ready stop recorded 2026-12-24 (commit dc98fc27) | – |
| T2 | docs | SA | self-review | – | `feature-discovery` | – | Ledger row `self-review SA`, copied from the SA hand-off note: every BR has an AC, rejecting rules have a negative AC | T1 |
| T3 | docs | SA | hand-off | – | none (hand-off) | – | Hand-off note in `## Discovery` → Ready; next ARC (Mikael Aditya N). SA stops | T2 |
| T4 | docs | ARC | self-review | – | `feature-plan` | – | Ledger row `self-review ARC` before the start bundle: `feature-plan` checklist; every BR and AC maps to a task Verification | T3 |
| T5 | docs | ARC | hand-off | – | none (hand-off) | – | Approved plan commit = hand-off SHA = fork SHA; next FE (Mikael Aditya N). ARC stops until T14 | T4 |
| T6 | fe | FE | ui | `apps/web/src/styles.css`, `apps/web/src/app/__root.tsx`, `apps/web/src/features/ticket/components/status-pill.tsx`, `apps/web/src/features/ticket/components/target-mark-pill.tsx`, other files with text on `bg-destructive/10`, `apps/web/src/features/activity-log/components/clean-dialog.tsx` (tint text only), `apps/web/src/components/layout/{sidebar-nav,sidebar,topbar}.tsx` (colors only), `apps/web/src/test/arch/palette.arch.test.ts`, `apps/web/src/test/layout/` | `frontend-ui` | DS-A01, DS-C08, BR1–BR5 (D1 tokens, D3) | `palette.arch.test.ts` locks the new `--sidebar-accent`, `--input`, `--ring`, `--destructive-text` values and asserts `lang="id"` in `__root.tsx` (AC5; fails first): `bun run --cwd apps/web check:arch`; `bun run --cwd apps/web typecheck`; `bun run --cwd apps/web test:ui src/test/layout`; visual: shell and pills (AC3, AC4, AC19) | T5 |
| T7 | fe | FE | ui | `apps/web/src/components/layout/` (every shell control file, `menu-search-trigger.tsx` and `user-avatar.tsx` included), `apps/web/src/features/ticket/notification/components/notification-bell.tsx`, `apps/web/src/router.tsx`, `apps/web/src/test/layout/` | `frontend-ui` | DS-N02, DS-B05, DS-A03, DS-L08, BR13–BR14 (D10, D11) | New `src/test/layout/sidebar.test.tsx` renders the collapsed `Sidebar`: the account chip is named "Akun" (AC22, fails first). New case in `src/test/layout/sidebar-nav.test.tsx`: a collapsed item without a counter is named by its title and has no `title` attribute (AC22, fails first); `bun run --cwd apps/web test:ui src/test/layout`; `bun run --cwd apps/web typecheck`; visual: topbar at 390 px, Cari menu, 404 (AC21, AC23) | T6 |
| T8 | fe | FE | ui | `apps/web/src/components/ui/{button,input,textarea,select,input-group,command}.tsx`, `apps/web/src/components/ui/form/*.tsx` (border, focus, text size only), filter inputs of `features/ticket/components/queue/queue-filters.tsx`, `features/ticket/work/components/worklist/worklist-filters.tsx`, `features/it-calendar/components/calendar-filters.tsx`, `features/activity-log/components/{filter-bar,clean-dialog}.tsx` (text size only), `apps/web/src/test/components/` | `frontend-ui` | DS-A01, DS-A02, DS-L08, BR1, BR2, BR12 (D1 border, D2, D9) | `bun run --cwd apps/web typecheck`; `bun run --cwd apps/web test:ui src/test/components`; `bun .agents/skills/frontend-verify/scripts/verify-greps.ts --include-ui`; visual: focus ring by keyboard, field boundary, 16px input at 390 px (AC1, AC2, AC20) | T7 |
| T9 | fe | FE | form | shared label part in `apps/web/src/components/ui/form/`, every `*Form` wrapper in `apps/web/src/components/ui/form/`, `apps/web/src/components/ui/file-dropzone.tsx`, `apps/web/src/features/ticket/components/ticket-create-page.tsx`, the direct labels of D4 (`clean-dialog.tsx` also drops `h-9` at `:179,200`, `filter-bar.tsx`, `holiday/components/index.tsx`, `queue-filters.tsx`, `assignment-dialog.tsx`), the caller files with title-case labels (grep `label="[A-Z][a-z]+ [A-Z]` under `apps/web/src/features/`), their tests under `apps/web/src/test/` | `frontend-forms`, `frontend-ui` | DS-T04, DS-O03, BR6, BR7 (D4, D5) | `src/test/components/form/form-wrapper.test.tsx` asserts no `uppercase` or `tracking-` on a wrapper label (AC7, fails first); `src/test/category/category-page.test.tsx` finds "Nama kategori" (AC17, fails first); `bun run --cwd apps/web test:ui`; `bun run --cwd apps/web typecheck`; visual: create page vs edit dialog, assign dialog fields at one 40px height (AC6, AC8) | T8 |
| T10 | fe | FE | ui | `apps/web/src/components/ui/dialog.tsx`, `apps/web/src/components/ui/dialog/bulk-others-dialog.tsx`, `apps/web/src/features/activity-log/components/clean-dialog.tsx`, `apps/web/src/features/category/components/{category-add-dialog,category-edit-dialog}.tsx`, `apps/web/src/features/department/components/rename-dialog.tsx`, `apps/web/src/features/holiday/components/{holiday-add-dialog,holiday-rename-dialog}.tsx`, `apps/web/src/features/ticket/components/assignment/{assignment-dialog,change-type-dialog,reject-dialog}.tsx`, `apps/web/src/features/ticket/components/ticket-edit-dialog.tsx`, `apps/web/src/features/ticket/work/components/{close-no-response-dialog,work-text-dialog}.tsx`, `apps/web/src/features/it-calendar/components/{calendar-day-dialog,calendar-summary-dialog}.tsx`, `apps/web/src/features/ticket/components/queue/queue-filters.tsx`, `apps/web/src/test/components/ui/` | `frontend-ui` | DS-L08, DS-L07, BR8 (D6) | New `src/test/components/ui/dialog-full-screen.test.tsx`: `fullScreenBelowSm` adds the full-screen layout classes, no prop adds none, `ConfirmDialog` has none (AC9, AC10, fail first); `bun run --cwd apps/web test:ui`; `bun run --cwd apps/web typecheck`; visual: reject dialog and cancel dialog at 390 px | T9 |
| T11 | fe | FE | form | the guard hook in `apps/web/src/components/ui/dialog/`, `features/ticket/components/assignment/reject-dialog.tsx`, `features/ticket/work/components/{work-text-dialog,close-no-response-dialog}.tsx`, `features/ticket/components/ticket-edit-dialog.tsx`, their tests under `apps/web/src/test/ticket/` | `frontend-forms`, `frontend-testing` | DS-O05, DS-W04, BR9 (D7) | `src/test/ticket/reject-dialog.test.tsx` adds outside click kept, Escape asks "Buang isian?", "Batal" keeps text, "Buang" closes, clean Escape closes (AC11–AC13, fail first); `src/test/ticket/work/confirm-dialogs.test.tsx` (close without response) and `src/test/ticket/ticket-edit-cancel-dialogs.test.tsx` add one dirty-Escape case each; `src/test/ticket/work/text-dialogs.test.tsx` adds a dirty-Escape case and an attachment-only case; `bun run --cwd apps/web test:ui src/test/ticket`; `bun run --cwd apps/web typecheck` | T10 |
| T12 | fe | FE | ui | `features/ticket/components/ticket-create-page.tsx`, `features/category/components/category-add-dialog.tsx`, `features/holiday/components/holiday-add-dialog.tsx`, `features/ticket/components/assignment/assignment-dialog.tsx`, `features/ticket/work/work-actions.ts`, `apps/web/src/test/ticket/work/work-actions.test.ts` | `frontend-ui`, `frontend-testing` | DS-B01, DS-B03, BR10 (D8) | `src/test/ticket/work/work-actions.test.ts`: own resolved ticket with reopen and close keys has exactly one primary (AC15, fails first): `bun run --cwd apps/web test:logic src/test/ticket/work`; `bun run --cwd apps/web test:ui src/test/ticket`; `bun run --cwd apps/web typecheck`; visual (AC14, AC18) | T11 |
| T13 | fe | FE | self-review | `docs/reviews/2026-12-24-fe-fiori-foundation-fe-security.md` | `frontend-security-review` | – | Affected tests and `bun run --cwd apps/web typecheck` green; `bun scripts/check-parity.ts --strict` (no new feature folder); security evidence file; ledger row `self-review FE`. No full gate here | T12 |
| T14 | fe | FE | hand-off | – | none (hand-off) | – | CODE track review (`agy:gemini-4-neon-high`) `APPROVED`; track branch merged into `feature/fe-fiori-foundation` with `git merge --no-ff` (O7); next ARC (Mikael Aditya N). FE stops | T13 |
| T15 | docs | ARC | docs | `docs/DESIGN.md`, `docs/design.rules.json`, `docs/architecture/0028-responsive-fiori-merge.md`, `docs/modules/*/ui.md` (label rows only), `.agents/skills/frontend-forms/references/server-errors-and-dialogs.md`, `.agents/skills/frontend-design/references/visual-alignment.md`, `.agents/skills/frontend-ui/references/design-tokens.md`, `.agents/skills/orchestrator/references/review-loop.md`, `.agents/skills/branch-finish/SKILL.md` | `module-documentation` | BR11 (D12) | `bun run check:workflow`; `bun .agents/skills/lessons-learned/scripts/lessons.ts check`; `bun -e 'JSON.parse(await Bun.file("docs/design.rules.json").text())'`; `rg -n -i -e 6f9fbc -e b8ccd9 docs/DESIGN.md .agents/skills/frontend-ui` shows only the dark-theme and history rows; committed before the CODE branch review (AC16) | T14 |
| T16 | docs | ARC | hand-off | – | none (hand-off) | – | Records commit; next QA (Mikael Aditya N). ARC stops | T15 |
| T17 | qa | QA | black box | `docs/qa/2026-12-24-fe-fiori-foundation.md` → Black box; evidence in `.design-board/fe-fiori-foundation-qa/` | `frontend-testing` | – | One BB case per AC1–AC23. The `sap-fiori` inspector with minted sessions on `ticketing_uiaudit` at 390, 768, 1280 px (answer Q4); every row PASS | T16 |
| T18 | qa | QA | white box | `docs/qa/2026-12-24-fe-fiori-foundation.md` → White box, Security review | `frontend-security-review`, `frontend-code-review` | – | One WB row per BR1–BR14 with `path:line` and its test; security evidence file PASS; CODE branch review `APPROVED` | T16 |
| T19 | qa | QA | self-review | – | none (QA checklist: docs/qa/README.md) | – | Ledger row `self-review QA`; QA final review round `APPROVED` (`.agents/prompt-review.md` → Team mode) | T17, T18 |
| T20 | qa | QA | hand-off | `docs/qa/2026-12-24-fe-fiori-foundation.md` → Sign-off | none (hand-off) | – | QA sign-off, then `branch-finish`, end stop to the user. QA stops | T19 |

Notes:
- N1: T6–T12 run in order in one worktree. They share files (layout, form wrappers, dialogs),
  so they never run in parallel.
- N2: A label string keeps a proper name or an abbreviation in its case ("WIB", "PIC", "IT").
- N4: The `Files` cell of T6–T12 is the minimum list. A task may also edit another file under
  `apps/web/src/` when its Design item clearly covers it (for example the `Sheet` close button
  for D10). The worker report names each added file; the CODE review checks it.
- N5: The first targets `#6892AE` and `#5E93B4` were measured only on `card` and `background`.
  The visual check found 2.99:1 on the lg filter row `bg-muted/50` (`queue-filters.tsx:84`, the
  DESIGN filter row recipe). The new values give `--input #5F8BA9` 3.65:1 on card, 3.17:1 on
  `muted`; `--ring #558DB0` 3.61:1 on card, 3.13:1 on `muted`. T15 records them in
  `docs/DESIGN.md` → Accessibility targets and adds an amendment line to ADR 0028 (L236).
- N3: The Codex worker needs `--dangerously-bypass-approvals-and-sandbox` to commit in a linked
  worktree (L092, `orchestrator/references/transports.md`). It runs only after the user approves
  the flag in the start bundle.

## Ownership

| Track | Owner | Worktree / branch | May write | Must not write |
|---|---|---|---|---|
| fe | FE holder, executor `PENDING` | `../ticketing-fe-fiori-foundation-fe` / `feature/fe-fiori-foundation-fe` | `apps/web/src/` (styles, `app/`, `components/`, `features/`, `router.tsx`, `test/`), the security evidence file `docs/reviews/2026-12-24-fe-fiori-foundation-fe-security.md` | `apps/api/`, `packages/`, `docs/` except that file, `.agents/` |
| docs | ARC (this session) | `feature/fe-fiori-foundation`, after the track merges | the files of T15, this plan's ledger | `apps/*/src/`, `packages/` |
| qa | QA (a new session of the holder) | `feature/fe-fiori-foundation`, after the records commit | `docs/qa/2026-12-24-fe-fiori-foundation.md`, its review records, this plan's ledger | `apps/`, `packages/`, `docs/modules/` |

## Execution Context

- Plan approved: user, 2026-12-24 (start bundle: design and plan, DESIGN r3 and PLAN r2 APPROVED)
- Execution mode: 1 (Full execution; user, 2026-12-24)
- Transport: `cli` (this session is not an Orca terminal)
- Orchestrator: claude:opus-5-5 (this session)
- Doc author: claude:opus-5-5 (this session), for SA and ARC = Mikael Aditya N
- Doc reviewer: agy:gemini-4-neon-high (effort high in the model id, L231), `--mode plan --sandbox`
- Main executor (the only track, `fe`): codex:gpt-6.2-sol, effort medium (`-c model_reasoning_effort=medium`), user 2026-12-24. Account: the Pro/Max login in `~/.codex`, launched with `env CODEX_HOME="$HOME/.codex"`. Never the Orca account that this session's `CODEX_HOME` names (user, 2026-12-24)
- Parallel executors: `be = none` (no backend track); `fe` = the Main executor
- Worker permission flag: `--dangerously-bypass-approvals-and-sandbox`, approved by the user 2026-12-24 for the track worktree `../ticketing-fe-fiori-foundation-fe` only (L092, N3). The worker spec limits writes to the `fe` ownership row
- Code reviewer: agy:gemini-4-neon-high, `--mode plan --sandbox`
- Review cap: 3
- Finish: push + draft PR + CI check
- GitHub tracking: no
- Team mode: team
- Positions: SA=Mikael Aditya N; ARC=Mikael Aditya N; BE=n/a; FE=Mikael Aditya N; QA=Mikael Aditya N
- QA report: `docs/qa/2026-12-24-fe-fiori-foundation.md`
- Contract SHA: n/a (no schema, contract, or permission change)
- Fork SHA (track worktree starts here): 4caa6872 (worktree `../ticketing-fe-fiori-foundation-fe`, branch `feature/fe-fiori-foundation-fe`)
- Base commit: 240432a2 (`origin/dev`)
- Environment per track: `fe` runs Vitest and `tsc` only: no database, no `REDIS_DB`, no server. QA browser check: scratch database `ticketing_uiaudit` and Redis port 6390 DB 13, as in `.design-board/ui-audit-2026-12-24/env.sh`

## Ledger

| Stage | Task | Agent:model | Commit in → out | Command | Exit | Evidence |
|---|---|---|---|---|---|---|
| self-review SA | – | claude:opus-5-5 (Mikael Aditya N) | 240432a2 → dc98fc27 | – | – | `feature-discovery/references/coverage.md` §2 and §4: every BR has an AC; rejecting rules have a negative AC (AC10, AC13); `## Discovery` → Ready |
| review-DESIGN | r1 | agy:gemini-4-neon-high | 1d1007ae | `agy --mode plan --sandbox` | REVISE, 1d1007ae, 3 high + 6 medium open (run cut at 10 min after the reply, L232) | [design r1](../reviews/2026-12-24-fe-fiori-foundation-design-r1.md) |
| task | design r1 fix | claude:opus-5-5 (ARC) | 1d1007ae → 049c96a1, b7148d00 | – | – | Q5 asked (sidebar accent); D1–D12 revised; L232; L010 and L055 owner lines improved |
| review-DESIGN | r2 | agy:gemini-4-neon-high | 049c96a1 | `agy --mode plan --sandbox` | REVISE, 049c96a1, 1 high + 2 medium open | [design r2](../reviews/2026-12-24-fe-fiori-foundation-design-r2.md) |
| task | design r2 fix | claude:opus-5-5 (ARC) | 049c96a1 → 5aa799ae, af113ee7 | – | – | D1, D5, D6, D12 fixed; L233 |
| review-DESIGN | r3 | agy:gemini-4-neon-high | 5aa799ae | `agy --mode plan --sandbox` | APPROVED, 5aa799ae, 0 open | [design r3](../reviews/2026-12-24-fe-fiori-foundation-design-r3.md); 2 low fixed in a50e716e |
| review-PLAN | r1 | agy:gemini-4-neon-high | a50e716e | `agy --mode plan --sandbox` | REVISE, a50e716e, 4 medium open | [plan r1](../reviews/2026-12-24-fe-fiori-foundation-plan-r1.md) |
| task | plan r1 fix | claude:opus-5-5 (ARC) | a50e716e → d9b95f65 | – | – | F1–F6 fixed; L234 |
| self-review ARC | – | claude:opus-5-5 (Mikael Aditya N) | d9b95f65 | `bun .agents/skills/design-board/scripts/render-board.ts --plan docs/plans/2026-12-24-fe-fiori-foundation.md` | 0 | `feature-plan` checklist: owner, skill, rules, and Verification on every task; AC1–AC23 and BR1–BR14 each map to a task; cited test files exist; token value grep done (L055); board renders without a plan-graph warning |
| review-PLAN | r2 | agy:gemini-4-neon-high | d9b95f65 | `agy --mode plan --sandbox` | APPROVED, d9b95f65, 0 open | [plan r2](../reviews/2026-12-24-fe-fiori-foundation-plan-r2.md); 1 low (ledger columns) fixed in the next commit |
| launch | O3 smoke test | codex:gpt-6.2-sol (medium, Pro/Max home) | f2b029dc → throwaway `chore/codex-probe-tmp` (removed) | `env -u DATABASE_URL -u REDIS_HOST -u REDIS_PORT -u REDIS_DB CODEX_HOME="$HOME/.codex" codex exec --dangerously-bypass-approvals-and-sandbox -C <wt> -m gpt-6.2-sol -c model_reasoning_effort=medium -o <out> - < <spec>` | 0 | `transports.md` §4 worker probe pass: both commits, Bun 1.4.5, Postgres and Redis reachable, no file left |
| verify | baseline | orchestrator (claude:opus-5-5) | 4caa6872 | `NODE_OPTIONS=--max-old-space-size=8192 bun run --cwd apps/web gate`; `bun run --cwd apps/web test:ui` | 0; 0 | Fe worktree before T6: conventions 0 error; arch 10/10; logic 855/855 (116 files); typecheck pass; UI 758/758 (81 files) |
| launch | T6–T13 | codex:gpt-6.2-sol (medium, Pro/Max home) | 4caa6872 → ac9d85f0 | `codex exec --dangerously-bypass-approvals-and-sandbox -C <fe wt> -m gpt-6.2-sol -c model_reasoning_effort=medium -o /tmp/fe-fiori/fe-1-out.txt - < /tmp/fe-fiori/spec-fe-1.txt` | 0; Outcome: failed (T7 scope gap) | T6 done; T7 stopped: `menu-search-trigger.tsx` (36px in the drawer) was not in the T7 file list |
| task | T6 | codex:gpt-6.2-sol | 4caa6872 → ac9d85f0 | `bun run --cwd apps/web check:arch`; `typecheck`; `test:ui src/test/layout` | 1 → 0; 0; 0 | RED: `--sidebar-accent:\s*#82acc5` not matched; GREEN 10/10; layout 59/59. Orchestrator reran `check:arch`: 10/10. Visual pending (orchestrator) |
| task | T7 scope fix | claude:opus-5-5 (ARC) | 7a51f321 | – | – | T7 Files widened to `apps/web/src/components/layout/` (D10 covers every shell control). No rule or AC change |
| launch | T7–T13 | codex:gpt-6.2-sol (medium, Pro/Max home) | 0bf2461b → 0bf2461b | `codex exec ... - < /tmp/fe-fiori/spec-fe-2.txt` | 0; Outcome: failed (T7 scope gap) | No commit. The drawer close button sits in `components/ui/sheet.tsx`, outside the T7 list |
| task | N4 scope rule | claude:opus-5-5 (ARC) | f2ea58ed | – | – | Task file lists are the minimum; a file a Design item covers may be added and is named in the report. Ownership unchanged (`apps/web/src/`) |
| launch | T7–T13 | codex:gpt-6.2-sol (medium, Pro/Max home) | 95b0fde2 → b377488a | `codex exec ... - < /tmp/fe-fiori/spec-fe-3.txt` | 0; Outcome: checkpoint (T13) | 7 commits; N4 files added: `components/ui/sheet.tsx` (T7), `checkbox.tsx`, `switch.tsx`, `slider.tsx` (T8) |
| task | T7 | codex:gpt-6.2-sol | 95b0fde2 → e9b99f19 | `test:ui src/test/layout`; `typecheck` | 1 → 0; 0 | RED: collapsed link `aria-label` null; GREEN layout 61/61 (AC22) |
| task | T8 | codex:gpt-6.2-sol | e9b99f19 → 31d7f12f | `typecheck`; `test:ui src/test/components`; `verify-greps.ts --include-ui` | 0; 0; 0 | Presentation task; components 118/118. Visual pending (orchestrator) |
| task | T9 | codex:gpt-6.2-sol | 31d7f12f → cb0ef1bb | `test:ui`; `typecheck` | 1 → 0; 0 | RED: 4 uppercase-label failures and `Nama kategori`; GREEN 761/761 (AC7, AC17) |
| task | T10 | codex:gpt-6.2-sol | cb0ef1bb → 364bc10a | `test:ui`; `typecheck` | 1 → 0; 0 | RED: full-screen class missing; GREEN 764/764 (AC9, AC10) |
| task | T11 | codex:gpt-6.2-sol | 364bc10a → bdd5f5d4 | `test:ui src/test/ticket`; `typecheck` | 1 → 0; 0 | RED: 9 failures find no "Buang isian?"; GREEN 386/386 (AC11–AC13). Orchestrator checked the hook against D7 |
| task | T12 | codex:gpt-6.2-sol | bdd5f5d4 → 84b14acd | `test:logic src/test/ticket/work`; `test:ui src/test/ticket`; `typecheck` | 1 → 0; 0; 0 | RED: primary actions `["reopen", "close"]`; GREEN logic 38/38, UI 386/386 (AC15) |
| self-review FE | T13 | codex:gpt-6.2-sol | 84b14acd → b377488a | `gate`; `test:ui`; `verify-greps.ts --include-ui`; `check-parity.ts --strict` | 0; 0; 0; 0 | [fe security](../reviews/2026-12-24-fe-fiori-foundation-fe-security.md): Findings none, Status PASS. Worker notes 2 trailing spaces in `clean-dialog.tsx` (`git diff --check`) for CODE review |
| verify | T13 checkpoint | orchestrator (claude:opus-5-5) | b377488a | `NODE_OPTIONS=--max-old-space-size=8192 bun run --cwd apps/web gate`; `bun run --cwd apps/web test:ui`; `bun run check:security -- --base 240432a2 --head HEAD` | 0; 0; 0 | Rerun in the fe worktree: arch 10/10; logic 856/856 (116 files); UI 775/775 (83 files); security-quality PASS (89 files, 1 scope). Security disposition: no finding, no continuation needed |
| verify | T6–T12 | orchestrator (claude:opus-5-5) | b377488a | `inspect.mjs <url> --browser <dir> --widths 390,768,1280 --no-tab --no-modes [--setup <open dialog>]` on Vite from the fe worktree, API on `ticketing_uiaudit`, minted sessions (admin, pemohon, staf) | 0 FAIL on 15 of 19 runs | Evidence in `.design-board/fe-fiori-foundation-visual-2026-12-24/` (gitignored). OK: full-screen form dialogs at 390 (reject, resolve, category add, clean), "Buang isian?" over the resolve dialog, 404 "Ke Halaman Utama", 44px drawer and topbar targets, one primary in the ticket header (Tugaskan + Tolak Tiket). Accepted: V1 medium, `--input #6892AE` is 2.99:1 against the lg filter row `bg-muted/50` (WCAG 1.4.11; `queue-filters.tsx:84`, DESIGN.md filter row recipe); V2 low, clean-dialog label `htmlFor="clean-days"` does not match input `#days`. Not a defect: disabled "Muat Ulang", "Buat Tiket", and "Pilih kategori" contrast (WCAG 1.4.3 exempts disabled controls); "Log Aktivitas" gradient-text heading (contrast not measurable) |
| review-CODE-fe | r1 | agy:gemini-4-neon-high | b377488a | `agy --mode plan --sandbox` per slice S1–S8 | REVISE, b377488a, 7 medium open | [code fe r1](../reviews/2026-12-24-fe-fiori-foundation-code-fe-r1.md); with V1–V3: 8 medium and 7 low accepted, 1 low rejected (S8 F1) |
| task | N5 token amendment | claude:opus-5-5 (ARC) | faf0ca89 | `bun .agents/skills/lessons-learned/scripts/lessons.ts check` | 0 | BR1, BR2, D1 take `--input #5F8BA9`, `--ring #558DB0` (measured on `muted`); L236 with its guard in `frontend-design/references/visual-alignment.md` |
| launch | CODE fe r1 fixes | codex:gpt-6.2-sol (medium, Pro/Max home) | 0c3657d1 → a39c5219 | `codex exec ... - < /tmp/fe-fiori/spec-fe-4.txt` | 0; Outcome: succeeded | 6 commits; every accepted r1 finding fixed; report `/tmp/fe-fiori/fe-4-out.txt` |
| task | CODE fe r1 V1, S1 F1 | codex:gpt-6.2-sol | 0c3657d1 → fcaa1658 | `bun run --cwd apps/web test src/test/arch/palette.arch.test.ts` | 1 → 0 | RED: `--input:\s*#5f8ba9` and `--ring:\s*#558db0` not matched, guard case `expected true to be false`; GREEN 3/3 |
| task | CODE fe r1 S2 F1–F5 | codex:gpt-6.2-sol | fcaa1658 → 086cf841 | `gate`; `test:ui` | 0; 0 | Presentation; drawer recheck shows no touch-target warning |
| task | CODE fe r1 S3 F1, S4 F1–F2 | codex:gpt-6.2-sol | 086cf841 → fc23b984 | `gate`; `test:ui` | 0; 0 | Presentation |
| task | CODE fe r1 S6 F1–F2, V2–V3 | codex:gpt-6.2-sol | fc23b984 → 2f220b68 | `test:ui src/test/activity-log/clean-dialog.test.tsx` | 1 → 0 | RED: label has no associated control; GREEN 6/6 |
| task | CODE fe r1 S7 F1 | codex:gpt-6.2-sol | 2f220b68 → 6b83a50b | `test:ui src/test/ticket/assignment-dialog.test.tsx -t AC18` | 1 → 0 | RED: "Alihkan" not `bg-primary`; GREEN AC18 |
| self-review FE | CODE fe r1 security re-review | codex:gpt-6.2-sol | 6b83a50b → a39c5219 | `gate`; `test:ui`; `verify-greps.ts --include-ui`; `git diff --check` | 0; 0; 0; 0 | Evidence file Re-review updated, Status PASS |
| verify | r1 fix head | orchestrator (claude:opus-5-5) | a39c5219 | `gate`; `test:ui`; `bun run check:security -- --base 240432a2 --head HEAD`; inspector on assignment, drawer, clean dialog | 0; 0; 0 | Logic 856/856, UI 777/777, security-quality PASS (93 files). Inspector: field-boundary FAIL gone (assignment 1280), no drawer touch-target warning, days input named. Left: gradient-text "Log Aktivitas" heading (not measurable, existing) |
| review-CODE-fe | r2 | agy:gemini-4-neon-high | a39c5219 | `agy --mode plan --sandbox` per slice r2-A, r2-B (delta b377488a..a39c5219) | APPROVED, a39c5219, 0 open | [code fe r2](../reviews/2026-12-24-fe-fiori-foundation-code-fe-r2.md). Track fe settled |
| task | T15 | claude:opus-5-5 (ARC, Mikael Aditya N) | d555c078 → c0cf3b8b | `bun run check:workflow`; `lessons.ts check`; `bun -e 'JSON.parse(...)'` on `docs/design.rules.json`; `rg -n -i -e 6f9fbc -e b8ccd9 docs/DESIGN.md .agents/skills/frontend-ui` | 0; 0; 0; 0 | D12 done: DESIGN front matter, token table, status badge snippet, light token column, Accessibility targets marked implemented with the N5 values, 7 Known Deviation rows removed, DS-O05 page-guard row corrected, DS-F02 sentence split (DESIGN and rules JSON). ADR 0028 Mermaid label and N5 amendment with observed ratios. Skills: frontend-forms guard hook, visual-alignment label and targets, frontend-ui token values, review-loop sentence, branch-finish four checks. Module `ui.md` label rows in sentence case (category, department, holiday, ticket, ticket/assignment, ticket/reply). `rg` hits only the dark column, the "Before" column, and the palette identity line (now names the derived tokens) |
| task | T16 | claude:opus-5-5 (ARC, Mikael Aditya N) | c0cf3b8b | – | – | Records commit; next QA (Mikael Aditya N). ARC stops |
| verify | O7 baseline | orchestrator (claude:opus-5-5) | c0cf3b8b | `check:bun`; web `gate`; `test:ui`; `build`; `verify-greps.ts --include-ui`; `check:security` (merge base); `check-parity.ts --strict`; `check-commit-msg.ts`; `check:positions`; `check:workflow` | 0 (all ten) | Logic 856/856, arch 10/10, UI 777/777, build ok, greps no hit (565 added lines), security-quality PASS (106 files, 1 scope), parity 0 error 0 warn, 40 subjects ok, positions 0 error. `apps/web` equals the approved track commit a39c5219 (`git diff a39c5219..HEAD -- apps/ packages/` empty) |
| review-CODE-branch | r1 | agy:gemini-4-neon-high | f51a4801 | `agy --mode plan --sandbox` per slice W1–W3 | REVISE, f51a4801, 6 medium open | [code branch r1](../reviews/2026-12-24-fe-fiori-foundation-code-branch-r1.md); 6 medium and 10 low accepted, 1 low rejected (W3 F4) |
| verify | black box pre-check | orchestrator (claude:opus-5-5, QA Mikael Aditya N) | f51a4801 | `inspect.mjs` with the tab walk on 9 screens (`/tmp/fe-fiori/vis/qa.sh`) | 3 of 9 with FAIL | Q1 medium: `TabsContent` takes focus with no visible change (`tabs.tsx:47`, WCAG 2.4.7). Q2 medium: selected "Cari menu" context line `text-muted-foreground` on `bg-accent` 3.92:1 (`menu-search.tsx:107`). Not a defect: disabled "Pilih kategori" and "Buat Tiket" on `/ticket/new` |
| launch | QA Q1, Q2 | codex:gpt-6.2-sol (medium, Pro/Max home) | fef74d09 → 4f7e844a | `codex exec ... - < /tmp/fe-fiori/spec-fe-5.txt` | 0; Outcome: succeeded | Report `/tmp/fe-fiori/fe-5-out.txt` |
| task | CODE branch r1 doc fixes | claude:opus-5-5 (ARC) | f51a4801 → 52dfb8c1 | `bun run check:workflow`; `lessons.ts check` | 0; 0 | W1 F1–F5, W2 F1–F6, W3 F1–F3, F5, F6 |
| task | QA Q1, Q2 | codex:gpt-6.2-sol | fef74d09 → 78f6115b | `gate`; `test:ui`; `verify-greps.ts --include-ui`; `git diff --check` | 0; 0; 0; 0 | `TabsContent` and `TabsTrigger` take the D2 ring; selected menu context 7.80:1. Logic 856/856, UI 777/777 |
| self-review FE | QA Q1, Q2 security re-review | codex:gpt-6.2-sol | 78f6115b → 4f7e844a | `frontend-security-review` | PASS | Evidence Re-review updated |
| verify | Q1, Q2 recheck | orchestrator (claude:opus-5-5, QA) | 4f7e844a | `inspect.mjs` tab walk on `/ticket/assignment` and "Cari menu" | 0; 0 | 0 FAIL on both at 390, 768, 1280 |
| review-CODE-branch | r2 | codex:gpt-6.2-sol (C1a, C1b); agy:gemini-4-neon-high (X1b) | 2bc9d2a7 | `codex exec -s read-only` per slice C1a, C1b; `agy --mode plan --sandbox` X1b; delta f51a4801..2bc9d2a7 | APPROVED, 2bc9d2a7, 0 medium open | [code branch r2](../reviews/2026-12-24-fe-fiori-foundation-code-branch-r2.md). First AGY launch: 429 quota, no reply (L237); user chose Codex Pro/Max for the Claude-written files. 8 low accepted |
| task | CODE branch r2 low fixes | claude:opus-5-5 (ARC) | 2bc9d2a7 → ab997564 | `bun run check:workflow`; `lessons.ts check` | 0; 0 | C1a F1–F4, C1b F1–F3; L237 with its guard in `transports.md` → Reviewers |
| launch | CODE branch r2 X1b F1 | codex:gpt-6.2-sol (medium, Pro/Max home) | a09d6643 → 0f8a776d | `codex exec ... - < /tmp/fe-fiori/spec-fe-6.txt` | 0; Outcome: succeeded | Evidence `Scope:` line only |
| task | CODE branch r2 X1b F1 | codex:gpt-6.2-sol | a09d6643 → 0f8a776d | `git diff --name-only` (both ranges); `git diff --check` | 0; 0 | `Scope:` names `4caa6872..78f6115b` (75 files) and the QA re-review `fef74d09..78f6115b` (2 files); orchestrator recount matches |
| review-CODE-branch | r3 | codex:gpt-6.2-sol (C); agy:gemini-4-neon-high (G) | a72b401c | `codex exec -s read-only` slice C; `agy --mode plan --sandbox` slice G; delta 2bc9d2a7..a72b401c | APPROVED, a72b401c, 0 medium open | [code branch r3](../reviews/2026-12-24-fe-fiori-foundation-code-branch-r3.md). Last round under cap 3. 4 low accepted as risks (wording), fix on the lessons-fold branch; no lesson |
| verify | final (branch-finish §2) | orchestrator (claude:opus-5-5, QA) | b6594227 | `check:bun`; web `gate`; `test:ui`; `build`; `verify-greps.ts --include-ui`; `check:security` (merge base); `check-parity.ts --strict`; `check-commit-msg.ts`; `check:positions`; `check:workflow`; `check-protected-branch.ts` | 0 (all eleven) | Logic 856/856, arch 10/10, UI 777/777, build ok, greps no hit (569 added lines), security-quality PASS (111 files, 1 scope; matches the evidence `Re-review:` ranges), parity 0 error 0 warn, 52 subjects ok, positions 0 error. Logs `/tmp/fe-fiori/final/` |
| task | T17 | claude:opus-5-5 (QA, Mikael Aditya N) | b6594227 → b0a99b4d | inspector `f-*` on 13 screens at 390, 768, 1280 px (`/tmp/fe-fiori/vis/qa.sh`) | 0 FAIL in scope | BB1–BB24 PASS. Exempt: 2 disabled controls on `/ticket/new`. Out of scope: O1 Dasbor IT chart focus, O2 pinned column covers pin buttons (no branch commit on either). Evidence `.design-board/fe-fiori-foundation-qa/` |
| task | T18 | claude:opus-5-5 (QA, Mikael Aditya N) | b6594227 → b0a99b4d | code reading; tests named per row | – | WB1–WB14 PASS; security evidence PASS; CODE branch r3 APPROVED |
| self-review QA | T19 | claude:opus-5-5 (QA, Mikael Aditya N) | 633d3d5d | `docs/qa/README.md` checklist | PASS | One BB case per AC1–AC23 (24 cases); one WB row per BR1–BR14 with `path:line` and its test, or the plan's visual evidence for presentation-only BR7, BR12, BR14; security evidence PASS; no open high or medium; no secret in the evidence; `Result:` line ends with the sign-off date (L216) |
| qa | QA final r1 | agy:gemini-4-neon-high | b3c2f61d | `agy --mode plan --sandbox --add-dir /tmp/fe-fiori` | APPROVED, b3c2f61d, 5 low | [QA final r1](../reviews/2026-12-24-fe-fiori-foundation-qa-final-r1.md); 5 low accepted and fixed; O1 evidence recorded again (`f-dashboard`); no lesson |
| task | QA final r1 low fixes | claude:opus-5-5 (QA, Mikael Aditya N) | b3c2f61d → 4f473920 | `git diff --check` | 0 | BB3 code-reading note, WB10 and WB7 citations, WB4 evidence, staff account name, O1 evidence |
| qa | QA final r2 | agy:gemini-4-neon-high | 4f473920 | `agy --mode plan --sandbox --add-dir /tmp/fe-fiori`; delta b3c2f61d..4f473920 | APPROVED, 4f473920, 0 open | [QA final r2](../reviews/2026-12-24-fe-fiori-foundation-qa-final-r2.md) |
| task | T20 | claude:opus-5-5 (QA, Mikael Aditya N) | 4f473920 | – | – | QA sign-off in the report; `branch-finish`; end stop to the user. QA stops |
