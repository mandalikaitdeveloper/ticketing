# 0028 Responsive Fiori merge

Status: Accepted (2026-12-24, user decision, plan `docs/plans/2026-12-24-fiori-responsive-rules.md`). Source: UI audit 2026-12-24. It has about 90 findings. Its four audit files are scratch notes and are not committed.

## Context

- `docs/DESIGN.md` adapts the SAP Fiori for Web floorplans to the Ticketing stack. It has no rule for what a floorplan does on a phone. DS-L07 only fixes the breakpoints and the form columns.
- The UI audit of 2026-12-24 found the gap in every group. Wide tables scroll sideways at 768px. Touch targets are 32 to 36px. On a phone, the list filters fill the first screen.
- The external `sap-fiori` benchmark skill (v4.2.0) treats a page as three layouts. Desktop follows Fiori Web. Tablet and phone follow the Fiori Android interaction patterns, translated to the browser.
- The same skill tells a new screen to adopt the Horizon theme. The theme uses `horizon-theme.css`, `fiori-shadcn.css`, and kit components. Ticketing already decided against this: Poppins, the operational blue palette, and shadcn/ui stay (DESIGN.md → Overview, DS-T01, DS-C01 to DS-C07, DS-N01 to DS-N05).

## Decision

1. **Identity at every width.** Poppins, the operational blue palette, shadcn/ui, the tokens of `apps/web/src/styles.css`, and the light theme come from `docs/DESIGN.md`. No width changes them.
2. **From `lg` (1024px).** The Fiori Web floorplans apply, as `frontend-design` describes them today.
3. **Below `lg`.** The Fiori Android interaction patterns apply, translated to the web and built with Ticketing components. Two bands sit below `lg`:
   - **Phone, below `md` (768px).** A list report or worklist shows object-cell cards, not a table. A list and its detail open one after the other. The primary action sits in a sticky bottom action bar.
   - **Band `md` to below `lg` (768px to 1023px).** A table stays only when it fits its container without sideways scroll after the low-priority columns are dropped. Otherwise the list shows object-cell cards. A list and its detail open one after the other, with no split view. Page actions stay in the header and finishing actions in the footer (DS-F02, DS-B02).
   - **Everywhere below `lg`.** The filters of a list report sit in a `Sheet`. The user applies the pending choices with "Terapkan". The search field stays inline. A touch target is 44px or more. Input text is 16px, so iOS does not zoom the page.
   - **Form dialog.** A form dialog is full screen below `sm` (640px).
4. **Breakpoints.** The Tailwind breakpoints of DS-L07 stay. The design does not convert Android dp values. It does not read the user agent.
5. **Browser behavior.** Browser Back, real links, visible focus, and zoom keep working at every width.
6. **No SAP theme.** Ticketing adds no Horizon theme, no `horizon-theme.css`, no `fiori-shadcn.css`, no SAP theme file, and no UI5.
7. **Rule.** DESIGN.md holds the rule as DS-L08. It applies to new screens and to screens a change touches. Older screens are a Known Deviation.

### Who decides what

| Concern | Owner | Applies |
|---|---|---|
| Identity: font, palette, components, tokens, theme | `docs/DESIGN.md` (DS-T, DS-C, DS-N, DS-S) | Every width |
| Floorplans, action placement, messages, wording | `docs/DESIGN.md` Screen Patterns (DS-F, DS-G, DS-O, DS-B, DS-M, DS-W) | From `lg`, and the content rules below `lg` |
| Layout and interaction below `lg` | DS-L08 and `frontend-design` → `references/responsive.md` | Phone (below `md`) and band `md` to below `lg` |
| Breakpoints and form columns | DS-L07 | Every width |

```mermaid
flowchart TB
    I["Identity (every width)<br/>Poppins, blue palette, shadcn/ui, styles.css tokens, light theme<br/>Owner: DESIGN.md"]
    D["From lg (1024px)<br/>Fiori Web floorplans<br/>table, filter row, object page, dialog"]
    M["Below lg<br/>Fiori Android patterns in web form<br/>object-cell cards, filter Sheet, bottom action bar,<br/>sequential list to detail, full-screen form dialog below sm,<br/>44px targets, 16px input text<br/>Phone (below md): cards, bottom bar. Band md to lg: fitting table or cards,<br/>page actions in the header, finishing actions in the footer"]
    X["Rejected: Horizon theme, SAP theme files, UI5,<br/>Android dp breakpoints, user-agent sniffing"]
    I --> D
    I --> M
    X -.-> I
```

## Alternatives considered

| Option | Why rejected |
|---|---|
| Adopt the Horizon theme of the `sap-fiori` skill (`horizon-theme.css`, `fiori-shadcn.css`, kit components) | It replaces the Poppins font, the blue palette, and the shadcn tokens. That breaks DS-T01 and DS-C01 to DS-C07 and the identity of Ticketing. The user rejected it |
| Desktop only: leave the phone to shrink the desktop layout | The audit shows what shrinking does: sideways table scroll, 32px targets, full-height filters |
| Status quo: DS-L07 breakpoints and "mobile-first" only | It names the breakpoints but no layout per floorplan. Each screen then chooses its own phone layout |

## Consequences

- A new or touched list, object page, and form dialog follows DS-L08. A screen needs a card layout, a filter `Sheet`, and a sticky bar. That is more work per screen than a shrinking table.
- No branch has built the shared primitives yet. Missing are an object-cell card, a filter `Sheet` pattern, and a bottom action bar. Also missing are 44px touch sizes and 16px input text below `lg`. A later approved `feature/` branch builds them. Until then DS-L08 is a rule for new and touched screens, and existing screens are a Known Deviation.
- The browser check of a screen uses three widths: 390, 768, and 1280. It also checks both sides of `lg`: 1023 and 1024.
- The `sap-fiori` skill stays a benchmark. A conflict between it and DESIGN.md goes to the user. `frontend-design` carries that guard.

## Revisit triggers

- Phone traffic of Ticketing becomes the main use. Then reconsider a phone-first floorplan set.
- The user approves a theme change. Then this record and DS-T01, DS-C01 to DS-C07 change together.
- The `sap-fiori` skill changes its mobile web mapping in a way that affects DS-L08.

## Accessibility targets from the same session

The user decided on 2026-12-24 to record WCAG targets for four tokens. They are targets, not implemented. DESIGN.md → Accessibility targets lists the values. The measurements below come from the script in the appendix.

Amendment (2026-12-24, `docs/plans/2026-12-24-fe-fiori-foundation.md` note N5, L236): the targets are implemented. The first `--input #6892AE` and `--ring #5E93B4` reach only 2.99:1 on the filter row `bg-muted/50`, so the branch uses `--input #5F8BA9` and `--ring #558DB0`. The same formula gives these observed ratios:

```text
--input #5f8ba9: card 3.65:1, background 3.42:1, muted 3.17:1
--ring #558db0: card 3.61:1, background 3.38:1, muted 3.13:1
```

## Appendix: measuring script

Run `bun contrast.ts` after you save the script in an empty scratch folder, for example `/tmp/fiori-rules/`. The script reads no repo file. The input values are the light tokens of `styles.css` at the base commit of this branch (`2378d43b`).

Observed output (2026-12-24):

```text
== Current ==
--input #b8ccd9: card 1.66:1, background 1.55:1
--ring #6f9fbc: card 2.85:1, background 2.67:1
destructive text on 10% tint: card 4.69:1, background 4.41:1, muted 4.09:1
sidebar active item (accent on accent/15): 4.06:1
sidebar counter badge (white on accent): 2.85:1
sidebar-foreground/35 on sidebar: 2.92:1
sidebar-foreground/40 on sidebar: 3.38:1
sidebar-foreground/45 on sidebar: 3.89:1
role line in a white popover (accent on card): 2.85:1

== Target ==
--input #6892ae: card 3.33:1, background 3.12:1
--ring #5e93b4: card 3.33:1, background 3.12:1
--destructive-text #b23528 (tint stays --destructive/10): card 5.28:1, background 4.96:1, muted 4.60:1
sidebar-foreground alpha: minimum 0.51, use /55: 5.07:1
--sidebar-accent #82acc5: active item 4.63:1; badge text --sidebar on accent 6.09:1
role line in a popover with text-muted-foreground: 5.60:1
```

Script (`contrast.ts`):

```ts
// WCAG 2.x contrast of the Ticketing light tokens. Run: bun contrast.ts
type RGB = [number, number, number];
const hex = (h: string): RGB => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGB;
const toHex = (c: RGB) => "#" + c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
const lin = (v: number) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const lum = (c: RGB) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
const ratio = (a: RGB, b: RGB) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const blend = (fg: RGB, bg: RGB, a: number): RGB => fg.map((v, i) => v * a + bg[i] * (1 - a)) as RGB;
const toHsl = ([r, g, b]: RGB): RGB => {
  [r, g, b] = [r / 255, g / 255, b / 255];
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  if (d === 0) return [0, 0, l];
  const s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
  const h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
};
const fromHsl = ([h, s, l]: RGB): RGB => {
  const f = (n: number) => { const k = (n + h / 30) % 12, a = s * Math.min(l, 1 - l); return 255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))); };
  return [f(0), f(8), f(4)].map(Math.round) as RGB;
};
const fmt = (n: number) => n.toFixed(2) + ":1";
// Walk the lightness (same hue and saturation) from `base` in `dir` until `ok` passes.
const walk = (base: RGB, dir: 1 | -1, ok: (c: RGB) => boolean): RGB => {
  const [h, s, l0] = toHsl(base);
  for (let l = l0; l > 0 && l < 1; l += dir * 0.001) { const c = fromHsl([h, s, l]); if (ok(c)) return c; }
  throw new Error("no value");
};

const background = hex("#f5f8fa"), card = hex("#ffffff"), muted = hex("#e8f0f5"), mutedFg = hex("#526b7c");
const input = hex("#b8ccd9"), ring = hex("#6f9fbc"), destructive = hex("#c0392b");
const sidebar = hex("#19293b"), sidebarFg = hex("#edf4f8"), sidebarAccent = hex("#6f9fbc"), white = hex("#ffffff");
const both = (c: RGB) => `card ${fmt(ratio(c, card))}, background ${fmt(ratio(c, background))}`;
const tint = (s: RGB) => blend(destructive, s, 0.1);

console.log("== Current ==");
console.log(`--input ${toHex(input)}: ${both(input)}`);
console.log(`--ring ${toHex(ring)}: ${both(ring)}`);
console.log(`destructive text on 10% tint: card ${fmt(ratio(destructive, tint(card)))}, background ${fmt(ratio(destructive, tint(background)))}, muted ${fmt(ratio(destructive, tint(muted)))}`);
console.log(`sidebar active item (accent on accent/15): ${fmt(ratio(sidebarAccent, blend(sidebarAccent, sidebar, 0.15)))}`);
console.log(`sidebar counter badge (white on accent): ${fmt(ratio(white, sidebarAccent))}`);
for (const a of [0.35, 0.4, 0.45])
  console.log(`sidebar-foreground/${a * 100} on sidebar: ${fmt(ratio(blend(sidebarFg, sidebar, a), sidebar))}`);
console.log(`role line in a white popover (accent on card): ${fmt(ratio(sidebarAccent, card))}`);

console.log("\n== Target ==");
const newInput = walk(input, -1, (c) => ratio(c, card) >= 3.1 && ratio(c, background) >= 3.1);
console.log(`--input ${toHex(newInput)}: ${both(newInput)}`);
const newRing = walk(ring, -1, (c) => ratio(c, card) >= 3.1 && ratio(c, background) >= 3.1);
console.log(`--ring ${toHex(newRing)}: ${both(newRing)}`);
const destText = walk(destructive, -1, (c) => [card, background, muted].every((s) => ratio(c, tint(s)) >= 4.6));
console.log(`--destructive-text ${toHex(destText)} (tint stays --destructive/10): card ${fmt(ratio(destText, tint(card)))}, background ${fmt(ratio(destText, tint(background)))}, muted ${fmt(ratio(destText, tint(muted)))}`);
let alpha = 0.01;
while (ratio(blend(sidebarFg, sidebar, alpha), sidebar) < 4.5) alpha += 0.01;
const a5 = Math.ceil(alpha * 20 - 1e-9) / 20;
console.log(`sidebar-foreground alpha: minimum ${alpha.toFixed(2)}, use /${Math.round(a5 * 100)}: ${fmt(ratio(blend(sidebarFg, sidebar, a5), sidebar))}`);
const newAccent = walk(sidebarAccent, 1, (c) => ratio(c, blend(c, sidebar, 0.15)) >= 4.6);
console.log(`--sidebar-accent ${toHex(newAccent)}: active item ${fmt(ratio(newAccent, blend(newAccent, sidebar, 0.15)))}; badge text --sidebar on accent ${fmt(ratio(sidebar, newAccent))}`);
console.log(`role line in a popover with text-muted-foreground: ${fmt(ratio(mutedFg, card))}`);
```
