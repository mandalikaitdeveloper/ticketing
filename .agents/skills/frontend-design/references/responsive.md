# Responsive design below `lg` (DS-L08)

The binding rule is DS-L08 in `docs/DESIGN.md`. The decision is
[ADR 0028](../../../../docs/architecture/0028-responsive-fiori-merge.md). This file shows how to
apply them to each floorplan.

The rule applies to new screens and to screens a change touches. An older screen that differs is a
Known Deviation. No shared primitive for the object-cell card, the filter `Sheet`, or the bottom
action bar exists yet. Compose them from `Card`, `Sheet`, and `Button`, and move the part to
`components/` on its second use (DS-N04, `docs/conventions/discovery.md` §4).

## The layers

| Layer | Owner | Applies |
|---|---|---|
| Identity: Poppins, blue palette, shadcn/ui, `styles.css` tokens, light theme | `docs/DESIGN.md` | Every width |
| Fiori Web floorplans | `references/floorplans.md` and the DS-F to DS-W rules | From `lg` (1024 px) |
| Fiori Android interaction patterns, in web form | This file | Below `lg` |

- Identity never changes with the width. The phone layout uses the same font, colors, radius, and
  components as the desktop layout.
- The Tailwind breakpoints of DS-L07 stay: base, `md` 768, `lg` 1024, `xl` 1280. Do not convert
  Android dp values. Do not read the user agent.
- Keep browser Back, real links, visible focus, and zoom working at every width.
- The external `sap-fiori` skill is a benchmark only. `docs/DESIGN.md` wins. Never copy its
  Horizon theme or its kit files (`SKILL.md` → What stays Ticketing).

## What changes below `lg`, per floorplan

### List report and worklist

| Part | From `lg` | Below `lg` |
|---|---|---|
| Rows | `DataTable` | On a phone (below `md`): a list of object-cell cards. Each card shows the identifier, one distinguishing value, and the status. Between `md` and `lg`, keep the table only when it fits its container without a sideways page scroll (DS-L05) |
| Filters | Filter row | Search stays inline. All other filters go into a `Sheet`. The user changes the choices, then taps "Terapkan". "Reset" clears the pending choices. Closing the `Sheet` keeps the applied query |
| Primary action | Beside the title (DS-F02) | In a sticky bottom action bar on a phone |
| Detail | Own page or side by side | A phone opens the detail as the next screen. It never shows list and detail together |

Rules for the object-cell card:

- Make the whole card one named link to the detail. Keep any secondary action as a sibling
  control, never nested inside the link.
- Give the card a visible alternative to swipe or long press. Show the identifier and the status
  first.
- Test long identifiers, long names, and a missing optional value.
- Keep the same data source, terms, and grants as the table. Resizing never changes the data.

Rules for the filter `Sheet`:

- The URL keeps the applied filters only (DS-G01). Pending choices stay in local state.
- Show the active filters as chips or a count on the trigger after "Terapkan".
- DS-G01 "apply at once" holds from `lg`. Inside the `Sheet`, "Terapkan" applies.

### Object page

- Keep one layout for display, edit, and create (DS-F03). Only the spacing and the action
  placement change.
- Keep the object header compact: identifier, name, and status. Show at most 5 key facts.
- Put the primary action in a sticky bottom action bar. Keep it clear of the virtual keyboard and
  of the browser chrome.
- A phone navigates in sequence: list, then detail, then back. Use real links. Do not add a
  history entry for a layout change alone.

### Form dialog

- A form dialog is full screen below `sm` (640 px). Long content scrolls inside the dialog. The
  footer stays visible.
- Keep the current field, its error, and the finishing action visible when the keyboard opens.
- Apply DS-O05 at every width: a dialog with a dirty free-text field asks "Buang isian?" on Escape,
  X, or "Batal", and ignores an outside click.
- A dialog with more than 8 fields or several groups is a page (DS-F04) at every width.

## Touch and text

- A touch target is 44 px or more below `lg`. Keep 8 px between two targets. Enlarge the hit area
  with padding, not with the visible control.
- Input text is 16 px below `lg`. A smaller size makes iOS zoom the page.
- Do not rely on hover. Touch has no hover.
- Check reflow at 320 px for vertical content. Keep the page free of horizontal scroll (DS-L05).
  Only a wide table or a calendar scrolls, and only inside its container.

## Verify a screen

Use the same role and the same data at each width. Resize the same session across the boundary and
back.

1. Open the screen at 390, 768, and 1280 px. Open it again at 1023 and 1024 px.
2. List: filter, pick a result that is not the first, open its detail, go back. Check that the
   query, order, selection, and focus stay.
3. Filter `Sheet`: change choices without "Terapkan", close, and check that the list did not
   change. Then apply and check the URL.
4. Form: type into a free-text field, resize, and check that the text and errors stay. Press
   Escape and check "Buang isian?".
5. Check keyboard order, visible focus, browser Back and Forward, and zoom to 200 percent.
6. Record the widths and what you observed in the module `ui.md`, the plan, or the PR. Mark a
   transition you did not observe as pending.

The app shell scrolls inside `main`. A full-page screenshot shows only the first viewport. Scroll
the `main` element, or capture it in parts, to see the rest.

## Audit a screen

Use this order when you audit a built screen.

1. **`docs/DESIGN.md` first.** It holds the binding rules. Check the DS-xxx rules and the Known
   Deviations.
2. **Then the `sap-fiori` audit method, as a benchmark.** It adds checks that DESIGN.md does not
   cover. It never overrides DESIGN.md.
3. **Give each finding one status:**

   | Status | Meaning |
   |---|---|
   | Violation | The screen breaks a binding rule. Cite the rule id |
   | Conflict | A benchmark rule and a DESIGN.md rule disagree. DESIGN.md wins; send the case to the user when the benchmark looks better |
   | Suggestion | No rule is broken. A change would help |
   | Open | A fact or a decision is missing. Ask the user |

4. **Collect runtime evidence at 390, 768, and 1280 px.** Use screenshots, and measured contrast
   and target sizes. A finding from code reading alone says so.
5. **Report once for a repeated cause.** One shared primitive that causes 20 findings is one finding.
