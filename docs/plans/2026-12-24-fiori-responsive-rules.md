# Plan: Fiori responsive rules and design decisions from the UI audit

Date: 2026-12-24 · Branch: `docs/fiori-responsive-rules` (flow §2.0) · Tier: Fast · Job: docs
Modules: `-`

## Brief

- Goal: the UI audit of 2026-12-24 (`.design-board/ui-audit-2026-12-24/`, about 90 findings) needs four user decisions in the design rules before any code fix starts.
- Expected result: ADR 0028, `docs/DESIGN.md`, `docs/design.rules.json`, and `frontend-design` state the responsive rule (R-merge), one form-label style, the green action scope, the dirty guard for text dialogs, and the WCAG token targets.
- Non-goals: any change under `apps/` or `packages/`; the per-screen questions of the audit files; dark mode.

## Design

User decisions (2026-12-24, AskUserQuestion):
1. R-merge: identity from `DESIGN.md` at every width; Fiori Web floorplans from `lg`; below `lg`, Fiori Android interaction patterns in web form (object-cell card lists, filters in a `Sheet` with "Terapkan", sticky bottom action bar, full-screen form dialogs, 44px touch targets). Tailwind breakpoints of DS-L07 stay. No Horizon theme, no SAP theme file.
2. One form-label style: sentence case, at least 12px. It replaces the 10px uppercase label.
3. DS-B01: only "Simpan" uses `success`. Create and send actions ("Buat Tiket", "Tambah", "Kirim Tanggapan") use the default primary.
4. DS-O05: a dialog with a dirty free-text field ignores an outside click and asks "Buang isian?" on Escape, X, or "Batal".
5. WCAG targets for the tokens: `--input` and `--ring` ≥ 3:1 on `card` and `background`; destructive text on a tint ≥ 4.5:1; sidebar text ≥ 4.5:1. `DESIGN.md` records the values as targets. A later `feature/` branch changes `styles.css` and the shared primitives.

Files: ADR in `docs/architecture/` with its index row; `docs/DESIGN.md` (new DS-L08, Typography, DS-B01, DS-O05, Known Deviations, Fiori Visual Alignment); `docs/design.rules.json` (same IDs); `.agents/skills/frontend-design/` (guard against the Horizon theme, a responsive reference, label and action rows).

## Tasks

| # | Track | Owner | Layer | Files | REQUIRED SKILL | Verification | Depends |
|---|---|---|---|---|---|---|---|
| T1 | docs | ARC | docs | `docs/architecture/0028-responsive-fiori-merge.md`, `docs/architecture/README.md`, `docs/DESIGN.md`, `docs/design.rules.json` | `frontend-design`, `module-documentation` | `bun -e 'JSON.parse(await Bun.file("docs/design.rules.json").text())'` exits 0; `rg -n -e DS-L08 -e 0028 docs/DESIGN.md docs/architecture/README.md` prints the new rows; token ratios recomputed with the script in the ADR (observed values) | – |
| T2 | docs | ARC | docs | `.agents/skills/frontend-design/SKILL.md`, `.agents/skills/frontend-design/references/` (new `responsive.md`; `actions-and-messages.md`, `object-and-form.md`, `component-map.md` rows that cite DS-B01, DS-O05, or the label style), every other skill hit of `rg -n -e uppercase -e DS-B01 -e DS-O05 -e success .agents/skills/frontend-ui .agents/skills/frontend-forms` | `frontend-design`, `lessons-learned` | `rg -n "Horizon" .agents/skills/frontend-design/SKILL.md` prints the guard; `rg -n "dialog form has no guard" docs .agents` prints nothing; `bun .agents/skills/lessons-learned/scripts/lessons.ts check` ok | T1 |
| T3 | qa | QA | self-review | – (DESIGN review record `docs/reviews/2026-12-24-fiori-responsive-rules-design-r<N>.md`), then PR into `dev` | none (QA checklist: docs/qa/README.md) | DESIGN review by agy (Gemini) on the final commit: APPROVED; `ci-ok` green on the PR | T2 |

## Execution Context

- Plan approved: user, 2026-12-24 (Plan stop, flow §5)
- Execution mode: 1 (after the Plan stop; flow §5)
- Transport: inline. When the Main executor is not this session, hand the plan mini to that
  executor's session; it runs inline there. A plan mini never goes to the `orchestrator`
- Main executor: claude:sonnet (subagent of this session)
- Code reviewer: agy:gemini-4-neon-high, effort high (DESIGN review, `.agents/prompt-review.md`)
- Review cap: 3
- Finish: stop before push
- Team mode: team
- Positions: SA=n/a; ARC=Mikael Aditya N; BE=n/a; FE=n/a; QA=Mikael Aditya N

## Ledger

Format: `docs/ai-development-flow.md` §7. Each position adds a `self-review <code>` row before
its hand-off.

| Stage | Task | Agent:model | Commit in → out | Command | Exit | Evidence |
|---|---|---|---|---|---|---|
| T1 | T1 | claude:sonnet (subagent) | e31ea8d3 → 6da4385e | `bun -e 'JSON.parse(await Bun.file("docs/design.rules.json").text())'`; `rg -n -e DS-L08 -e 0028 docs/DESIGN.md docs/architecture/README.md`; `bun /tmp/fiori-rules/contrast.ts` | 0; 0; 0 | JSON valid, 72 rule ids unique; DS-L08 and 0028 rows found; ratios observed: input 3.21/3.01, ring 3.20/3.00, destructive text 5.18/4.87/4.52, sidebar alpha 5.07, accent 4.50; no lesson |
| T2 | T2 | claude:sonnet (subagent) | 6da4385e → b819906b | `rg -n "Horizon" .agents/skills/frontend-design/SKILL.md`; `rg -n "dialog form has no guard" docs .agents`; `bun .agents/skills/lessons-learned/scripts/lessons.ts check` | 0; 0 (one hit: this plan's own T2 row); 0 | Guard printed at SKILL.md:32; the only no-guard hit is the plan's Verification text; lessons check ok (6 old index warnings, none new); no lesson |
| self-review QA | T3 | claude:opus-5.5 | b819906b → 505fe0e0 | sentence-length awk on the added lines; twin grep `full screen` in docs + skills; `bun /tmp/fiori-rules/contrast.ts`; AGY 1.6.3 write probe in /tmp/agy-probe | 0; 0; 0; 0 | 2 ADR sentences over 25 words split; DS-L07/DS-L08 twins agree; targets at exactly 3.00 and 4.50 got a margin (now input 3.33/3.12, ring 3.33/3.12, destructive text 5.28/4.96/4.60, accent 4.63); AGY 1.6.3 `--mode plan --sandbox` denied write_file and a shell write (observed); model ids carry the effort, `--effort` with a suffixed model fails |
| DESIGN r1 fix | T1, T2 | claude:sonnet (subagent) | 281a61b2 → be951b9e | JSON parse of `docs/design.rules.json`; sentence-length scan of the diff; twin grep per changed rule; `bun .agents/skills/lessons-learned/scripts/lessons.ts check` | 0; 0; 0; 0 | 22 findings fixed (s1 F1–F8, s2 F1–F9, s3 F1–F5); md-to-lg band and DS-B01/DS-B03 decisions applied in every twin; no lesson |
| DESIGN r1 | T3 | agy:gemini-4-neon-high | 281a61b2 | `agy --mode plan --sandbox --model gemini-4-neon-high --print` × 3 slices | 0 | REVISE s1/s2/s3, 22 findings (13 medium, 9 low), all accepted; docs/reviews/2026-12-24-fiori-responsive-rules-design-r1.md |
| DESIGN r2 | T3 | agy:gemini-4-neon-high | be7fc9ed | same, delta 281a61b2..be7fc9ed × 3 slices | 0 | s1 APPROVED, s2 REVISE (1 medium), s3 APPROVED; fixed in aa87b787 (coordinator); docs/reviews/2026-12-24-fiori-responsive-rules-design-r2.md |
| DESIGN r3 | T3 | agy:gemini-4-neon-high | 14259a60 | same, delta be7fc9ed..aa87b787, one slice | 0 | APPROVED; 2 low deferred to the next DESIGN.md branch; docs/reviews/2026-12-24-fiori-responsive-rules-design-r3.md |
| CI #218 | T3 | – | 0f4b15c0 | GitHub `ci-ok` | 1 | job `workflow` failed: `Missing reference: frontend-ui/references/responsive.md`; lesson L230 |
| fix | T3 | claude:opus-5.5 | 0f4b15c0 → edf7ba93 | `bun run check:workflow`; `bun run test:scripts`; `bun run typecheck:scripts`; `lessons.ts check` | 0; 0; 0; 0 | full path for the cross-skill reference; L230 and L231 with guards |
| DESIGN r4 | T3 | agy:gemini-4-neon-high | edf7ba93 | scope-limited round, delta 0f4b15c0..edf7ba93 | 0 | APPROVED; 2 low deferred; docs/reviews/2026-12-24-fiori-responsive-rules-design-r4.md |

## Record

QA report: n/a — docs-only change, no endpoint, screen, or form change

Lessons: candidates for the next docs commit, not written here because a new file after the approval voids it: (1) AGY 1.6.3 model ids carry the effort (`gemini-4-neon-high`); `--effort` with a suffixed id fails, so `transports.md` §2 needs the note; (2) a new responsive rule must cite its exception in each sibling rule and twin (DS-F02, DS-B02, layout patterns, skills); r1 and r2 both found misses. Deferred: r3 F1, F2 (low)
