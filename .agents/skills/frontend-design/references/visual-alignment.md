# Visual alignment with Fiori

What Ticketing takes from the Fiori visual foundations, and what it keeps. `docs/DESIGN.md` and
`apps/web/src/styles.css` stay the authority for values. `frontend-ui` →
`references/design-tokens.md` lists the tokens.

## Kept as it is (not aligned)

| Area | Ticketing rule | Reason |
|---|---|---|
| Font | Poppins only (DS-T01) | The Fiori typeface is proprietary |
| Palette | Operational blue (DS-C01–C07) | Product identity |
| Components | shadcn/ui only (DS-N01–N05) | No second UI kit |
| Theme | Light only | Dark mode is an open decision |
| Radius | `rounded-md` from `--radius` (DS-S01) | Product identity |

## Binding now (mapping only, no new token)

### Semantic states (DS-C08)

| Fiori state | Meaning | Ticketing token |
|---|---|---|
| Negative | Error, blocked, destroyed | `destructive` |
| Critical | Warning, needs attention | `warning` |
| Positive | Success, completed | `success` |
| Information | Non-blocking guidance | `info` |
| Neutral | No semantic meaning | `border-border bg-muted text-muted-foreground` |

- Status surface: `border-<token>/25 bg-<token>/10 text-<token>`. For `destructive`, the text is
  `text-destructive-text`. Solid surface: `bg-<token> text-<token>-foreground` (DS-C04).
- One state per element. A state color is never decoration.

### Elevation by container (DS-E04)

| Fiori level | Container | Ticketing |
|---|---|---|
| 0 | Page content, tables, cards | Flat: `border border-border` (DS-E01). A card that must lift may use `shadow-card` (DS-E02) |
| 1 | Menus, a sticky footer bar | The shadow of the primitive (`DropdownMenu`, `Select`) |
| 2 | Popovers, toasts, tooltips | The shadow of the primitive (`Popover`, sonner, `Tooltip`) |
| 3 | Dialogs, sheets | The shadow of the primitive (`Dialog`, `Sheet`) |

- Elevation follows the container type. Feature code adds no other shadow to lift an element.
- A new overlay primitive uses `shadow-elevated` (DS-E02). Never a literal shadow.
- The existing overlay primitives use the Tailwind `shadow-md` and `shadow-lg` utilities. This
  is a Known Deviation from DS-E02. Moving them to the shadow tokens is a target of the feature
  branch below.

### Form label (DS-T04)

- A form label is sentence case, `text-xs font-semibold text-muted-foreground`, no uppercase and
  no letter spacing. The shared `FormLabel` part of the `*Form` wrappers renders it.

### Layout below `lg` (DS-L08)

- Phone (below `md`): object-cell cards, sequential list and detail, a sticky bottom action bar.
- Band `md` to below `lg`: a fitting table or cards, sequential list and detail, the primary
  action in the header.
- Everywhere below `lg`: filters in a `Sheet`, 44 px targets, 16 px input text.
- Details: `references/responsive.md`.

### Breakpoints (DS-L07)

Ticketing uses the Tailwind breakpoints. They win. The Fiori sizes are a reference only and do
not match them exactly.

| Ticketing breakpoint | Width | Nearest Fiori size |
|---|---|---|
| base | below 768 px | S (up to 599 px) and the lower part of M |
| `md` | from 768 px | M (600–1023 px) |
| `lg` | from 1024 px | L (1024–1439 px) |
| `xl` | from 1280 px | Upper part of L, and XL (from 1440 px) |

- Write mobile-first: base, then `md`, `lg`, `xl` (DS-L02). The sidebar breakpoint stays `lg`.
- Page padding grows with the size: `p-4 md:p-6` on `main`. Do not add page padding in a feature.
- Form columns: 1 at base, up to 2 from `md`, up to 3 from `lg`.
- A form dialog is full screen below `sm` (640 px). The layout below `lg` follows DS-L08
  (`responsive.md`).

### Motion and icons

- Use 100–200 ms for a small interaction and 200–500 ms for a state change.
- Keep an animation above 500 ms for loops only: spinner, skeleton.
- Every task works without animation. Respect the reduced-motion setting.
- The default icon size is 16 px (`size-4`). Use 12 px at least and 48 px at most.
- An icon never replaces an essential label. Hide a decorative icon from assistive technology.

## Accessibility targets (implemented)

The contrast token values for `--input`, `--ring`, destructive text on a tint, and the sidebar
text are implemented. They live in `docs/DESIGN.md` → Accessibility targets and `styles.css`.
Do not hardcode them in a feature file. Measure a boundary or ring token on every surface a
field sits on, `muted` included, not only `card` and `background` (L236).

## Target (not binding yet)

These items need changes to `styles.css` and to shared primitives. A `feature/` branch makes
those changes and makes the items binding. The same PR adds their DS ids and updates the
`DESIGN.md` tables (`docs/DESIGN.md` → Change Process). Until then, follow the current
`DESIGN.md` values. Do not apply a target in a feature file on your own.

### Content density

| | Fiori | Ticketing today |
|---|---|---|
| Compact (mouse and keyboard) | Rows and toolbars 32 px | `Button` `sm` 32 px, `default` 40 px; `Input` 40 px; filter controls 36 px; icon button 32 px |
| Cozy (touch) | Touch target 44 px | Binding below `lg` through DS-L08. Existing primitives are a Known Deviation |

Target rules:

- One density per page. Never mix compact and roomy controls in one region.
- Desktop data screens use compact controls: 32 px rows and toolbar controls.
- On a touch device, an interactive target is 44 px or more. Below `lg` this is binding through
  DS-L08.
- The font size does not change with density.

### Minimum text size

| | Fiori | Ticketing today |
|---|---|---|
| Control text | Medium (14 px in the Quartz scale) | `text-sm` (14 px) |
| Small text | 12 px, for timestamps and units only | Table text is `text-xs` (12 px). `text-[9px]`, `text-[10px]`, and `text-[11px]` remain in badges, status pills, KPI labels, dialog subtitles, and other metadata. Form labels are `text-xs`, sentence case, through `FormLabel` (DS-T04) |

The Horizon scale gives no pixel values in the source. The 12 px and 14 px values come from the
Quartz scale of the same guidelines.

Target rules:

- No UI text below 12 px.
- 12 px is for secondary text only: metadata, units, timestamps.
- Control text has no fixed line height. Long wrapped text uses a line height of 1.5.

Size of the change (measured on `main` @ `94d93237`): about 1,200 lines in more than 250 files
under `apps/web/src` use `text-[9px]`, `text-[10px]`, or `text-[11px]`. Most are in feature files,
not in shared primitives. The feature branch must plan this as its own task.

### Neutral token

The neutral state uses the `muted` pair today. A dedicated `neutral` token is a target of the same
feature branch. Do not add it here.
