# Plan: Dasbor IT layout and charts

Date: 2026-12-22 · Branch: `feature/it-dashboard-layout` (flow §2.0) · Tier: Standard · Job: feature
Modules: [ticket/dashboard](../modules/ticket/dashboard/README.md), [ticket/summary](../modules/ticket/summary/README.md)

## Discovery

- Problem: the page holds seven KPI and count cards and two lists of the same weight. On a 1440×900 screen the late count and the workload sit below the fold; on a 390 px phone the late list comes after all four count cards. Evidence: screenshots of a scratch run (`/tmp/itdash/before-desktop.png`, `/tmp/itdash/before-mobile.png`; scratch data of 37 tickets).
- Decisions: dashboard README → Clarifications → Session 2026-12-22 (Q12 to Q17), BR16 to BR19, AC28 to AC36. Ready: 2026-12-22, user.
- Practice: compare categorical counts with bars on a common baseline, not with pie or donut angles; label each bar with its value. Source: Cleveland & McGill (1984), "Graphical Perception", JASA 79(387), ranking of position and length over angle and area. [Certain]
- Practice: the shadcn/ui `Chart` component wraps Recharts and reads colors from CSS variables; `accessibilityLayer` adds keyboard and screen-reader support. Source: <https://ui.shadcn.com/docs/components/chart>. [Likely: read 2026-12-22 from memory of the docs; T1 checks the installed component text]
- Codebase findings: the page is `features/ticket/dashboard/components/dashboard-page.tsx`; the S7 cards are `features/ticket/summary/components/*`; the workload answer is already ordered by BR7 (`apps/api/src/modules/application/ticket/dashboard/dashboard.service.ts`). No chart library is installed (`apps/web/package.json`); `recharts` 3.11.3 peers accept React 19 and need `react-is` (`bun info recharts peerDependencies`). No chart tokens exist in `styles.css`; the charts use `--primary` and `--destructive`.

## Change brief

- What: rebuild the page into three bands (BR16): four KPI tiles; the late list and a stacked workload bar chart; four horizontal bar charts for the S7 data. Add the shadcn/ui `Chart` component and `recharts`.
- Why: the user cannot see where to start, and the counts are hard to compare (Q12).
- Contract: none. No Prisma, `@ticketing/shared`, endpoint, or permission change. The approval commit is the hand-off SHA.
- Reuse: `CardShell` and `CardHeading` (loading, error, data time per card), `formatDuration` / `formatAverage`, the label maps of `ticket.labels.ts`, `useSummaryCards`, `useDashboardCards`.
- Non-goals: trend charts (no time series endpoint), filters, new KPIs, dark mode.

## Per position

| Position | Holder | Tasks | Done when | Hand-off to |
|---|---|---|---|---|
| SA | Mikael | discovery delta (done) | Ready 2026-12-22 | ARC |
| ARC | Mikael | this plan; T5 records | plan approved; records committed | FE; QA |
| FE | Mikael (executor claude:sonnet) | T1 to T4 | tests, gate, security gate green | ARC |
| QA | Mikael | T6 to T8 | QA report PASS, signed | user (merge) |

## Tasks

| # | Track | Owner | Layer | Files | REQUIRED SKILL | Rules | Verification | Depends |
|---|---|---|---|---|---|---|---|---|
| T1 | fe | FE | ui | `apps/web/package.json`, `bun.lock`, `apps/web/src/components/ui/chart.tsx` | `frontend-ui` | DS-N04, FU, dependency audit | `bun audit` no high or critical; `bun pm ls --all` lists `recharts@3.x` and `react-is@19.x` (peers of React 19); `rg -n -e accessibilityLayer -e ResponsiveContainer apps/web/src/components/ui/chart.tsx` names the props the charts use; `bun run --cwd apps/web typecheck` 0 | – |
| T2 | fe | FE | logic | `apps/web/src/features/ticket/dashboard/dashboard.charts.ts`, `apps/web/src/test/ticket/dashboard/dashboard.charts.test.ts` | `frontend-testing` | FD08, FQ01 | `bun run --cwd apps/web test:logic src/test/ticket/dashboard/dashboard.charts.test.ts` fails first, then passes (AC30 to AC33) | T1 |
| T3 | fe | FE | ui | `apps/web/src/features/ticket/dashboard/components/*`, `apps/web/src/features/ticket/summary/components/*`, `apps/web/src/test/ticket/dashboard/dashboard-page.test.tsx`, `apps/web/src/test/ticket/summary/summary-cards.test.tsx`, `apps/web/src/test/ticket/summary/summary.utils.test.ts`, `apps/web/src/test/ticket/gaps/summary-dashboard-gaps.test.tsx` (added 2026-12-22 by ARC: it imports the removed S7 cards), `apps/web/src/test/setup.ts` (ResizeObserver stub only if Recharts needs it in jsdom) | `frontend-design`, `frontend-ui`, `frontend-testing` | DS-F, DS-G06, FU04, FU08, FQ02 | `bun run --cwd apps/web test:ui src/test/ticket` pass: block order (AC28); Lewat Target color (AC34); Tiket Terbuka value and hint (AC36); staff name link with `assignee_id` (AC35); the value text of each chart row and the workload text "6 terbuka · 4 lewat target" (AC30, AC33); loading skeleton, error Alert with "Coba Lagi", and empty text per chart (DS-G06, FU04). `bun run --cwd apps/web typecheck` 0; visual: desktop and phone | T2 |
| T4 | fe | FE | self-review | evidence `docs/reviews/2026-12-22-it-dashboard-layout-fe-security.md` | `frontend-security-review` | FS01 to FS11 | evidence file `Status: PASS`; ledger `self-review FE` | T3 |
| T5 | docs | ARC | docs | `docs/modules/ticket/dashboard/{README,ui}.md` status, `docs/prd/README.md` row (`qa`, `Next: QA`) | `module-documentation` | – | `git diff --stat` only these files | T4 |
| T6 | qa | QA | black box | `docs/qa/2026-12-22-it-dashboard-layout.md` | `frontend-testing` | FQ06 | browser run on the scratch data: AC28, AC29, AC33, AC34, AC35 (click a staff name), a tooltip on hover, keyboard focus reaches every link; desktop 1440 and phone 390 screenshots in `/tmp/itdash/` (never committed) | T5 |
| T7 | qa | QA | self-review | QA report white box BR16 to BR19 | none (QA checklist: docs/qa/README.md) | – | report `Result: PASS` | T6 |
| T8 | qa | QA | hand-off | PR into `dev` | none (hand-off) | POLICY.md | `ci-ok` green; user merges | T7 |

Gates (not tasks): the security gate after T3 (T4), the whole-branch CODE review after T5, the QA final review after T7.

Notes:
- N1: Recharts `ResponsiveContainer` measures its parent; jsdom has no layout. UI tests assert the text rows and the block order, not SVG geometry. The chart rows (T2) carry every number; the components only render them.
- N2: the value text at the bar end is a Recharts `LabelList`; the same text is in the tooltip. Color never carries a value alone.
- N3: the summary card components may become unused; remove only files that this change makes unused, with their tests.

## Ownership

| Track | May write |
|---|---|
| fe | `apps/web/package.json`, `bun.lock`, `apps/web/src/components/ui/chart.tsx`, `apps/web/src/features/ticket/{dashboard,summary}/` (T1 to T3), `apps/web/src/test/ticket/{dashboard,summary}/`, `apps/web/src/test/ticket/gaps/summary-dashboard-gaps.test.tsx`, `apps/web/src/test/setup.ts`, `docs/reviews/2026-12-22-it-dashboard-layout-fe-security.md` |
| docs (ARC) | `docs/modules/ticket/{dashboard,summary}/`, `docs/prd/README.md`, this plan's ledger |
| qa | `docs/qa/2026-12-22-it-dashboard-layout.md`, `docs/reviews/2026-12-22-it-dashboard-layout-*` |

## Execution Context

- Plan approved: user, 2026-12-22 (start bundle)
- Execution mode: `1` (Full execution; user, 2026-12-22)
- Transport: `inline`
- Orchestrator: none
- Doc author: this session `claude:claude-opus-5-5` (SA delta, ui.md, plan)
- Main executor: `claude:sonnet` subagent of this session (user choice 2026-12-22)
- Parallel executors: none
- Doc reviewer: `codex:gpt-6-luna`, effort medium (combined DESIGN+PLAN review)
- Code reviewer: `codex:gpt-6-luna`, effort medium
- Review cap: Standard, 2
- Finish: push + PR + CI check; merge after the user's go-ahead
- GitHub tracking: `no`
- Team mode: `team`
- Positions: `SA=Mikael; ARC=Mikael; BE=n/a; FE=Mikael; QA=Mikael`
- QA report: `docs/qa/2026-12-22-it-dashboard-layout.md` (scope: AC28 to AC36, BR16 to BR19)
- Browser verification: yes (user, 2026-12-22): scratch database `ticketing_itdash`, Redis 6390 db 6, API :4100, web :4101, minted sessions
- Contract SHA: `n/a`
- Base commit: `0bf8cf79`
- Environment per track: `n/a` for tests (Vitest only)

## Ledger

| Stage | Task | Agent:model | Commit in → out | Command | Exit | Evidence |
|---|---|---|---|---|---|---|
| self-review SA | – | claude:claude-opus-5-5 | 0bf8cf79 → 5eba3962 | discovery checklist (Ready 2026-12-22, user) | 0 | BR16 to BR19, AC28 to AC34, no ASSUMPTION |
| self-review ARC | – | claude:claude-opus-5-5 | 5eba3962 | feature-plan checklist | 0 | owner, skill, rules, Verification per task; one owner per path |
| DESIGN+PLAN r1 | – | codex:gpt-6-luna (medium) | 5eba3962 | codex exec -s read-only -c approval_policy=never | 0 | REVISE: F1 in part, F2–F8 accepted; docs/reviews/2026-12-22-it-dashboard-layout-design-plan-r1.md |
| DESIGN+PLAN r2 | – | codex:gpt-6-luna (medium) | 410136fc | codex exec -s read-only -c approval_policy=never | 0 | REVISE: AC31 labels and QA scope accepted, fixed in d8fd5d55; cap reached, no high or medium open; docs/reviews/2026-12-22-it-dashboard-layout-design-plan-r2.md |
| baseline | – | claude:claude-opus-5-5 | 75c39b7f | apps/api build; NODE_OPTIONS=--max-old-space-size=8192 bun run --cwd apps/web gate | 1, then 0 | first run: 7 auth SSO tests failed because a scratch `apps/web/.env` set VITE_API_URL; file moved out, gate 0: 115 files, 849 tests. Lesson L223 |
| plan update | T3 | claude:claude-opus-5-5 (ARC) | – | grep missed `test/ticket/gaps/summary-dashboard-gaps.test.tsx` in the T3 file list | – | FE executor stopped at its write list (correct); ARC added the file to T3 and Ownership. No lesson: L055 already says to grep tests outside the module before a plan; this plan missed it |
| visual check T3 | T3 | claude:claude-opus-5-5 | e142dea1 | shot.py (1440×1700, 390×3600) on scratch data | 0 | defects: resolution chart scale wrong (Rendah 2 hari 2 jam not the longest bar), value text wraps, labels truncated ("Menunggu ...", "A... Nonaktif"), bars use about half the card, band 2 cards stretched. ARC corrected ui.md (band 3 two columns, top aligned, label wraps); fix dispatched to FE |
| T1 | T1 | claude:sonnet (subagent) | 1e9cb28d → d7e59b45 | bun add recharts react-is; bun audit; typecheck; check:arch | 0 | recharts 3.11.3, react-is 19.3.1; audit: 2 moderate (minimatch under apps/api ts-morph, existed before), no high or critical |
| T2 | T2 | claude:sonnet (subagent) | d7e59b45 → 9843631c | test:logic dashboard.charts.test.ts | 1 (RED), then 0 | RED: module not found; GREEN 6/6 |
| T3 | T3 | claude:sonnet (subagent) | 7ce5499b → f6618757 | gate; test:ui src/test/ticket; build | 0 | logic 854, ui 375; client dashboard chunk 404 kB (115.5 kB gzip) |
| T4 security | T4 | claude:sonnet (subagent) | f6618757 → e142dea1 | check:security | 1, then 0 | FSEC002 on `dangerouslySetInnerHTML` in ChartStyle; fixed in 3c8fb804 (CSS variables through `style`); PASS (27 changed files); docs/reviews/2026-12-22-it-dashboard-layout-fe-security.md |
| self-review FE | T4 | claude:sonnet (subagent) | e142dea1 | frontend-security-review checklist | 0 | Status PASS |
| T3 fix 1 | T3 | claude:sonnet (subagent) | 8b1487af → 333a738a | gate; test:ui; check:security | 0 | band 3 two columns, label/bar/value columns, top aligned; resolution scale was right, space was the cause (test added) |
| T3 fix 2 | T3 | claude:sonnet (subagent) | 333a738a → ecded199 | gate; test:ui; check:security | 0 | badge under the label; phone 390 labels whole |
| visual check | T3 | claude:claude-opus-5-5 | ecded199 | shot.py 1440×1700 and 390×3600 | 0 | desktop and phone pass; frontend-design overview checklist pass |
| T5 | T5 | claude:claude-opus-5-5 (ARC) | ecded199 | records | 0 | BR16–BR19 implemented; ui.md status; PRD row qa, Next QA |
| CODE r1 | – | codex:gpt-6-luna (medium) | 1b42cfa2 | codex exec -s read-only -c approval_policy=never | 0 | REVISE: F1 (medium) accepted in part: ui.md text fixed, tooltip shows the full label; docs/reviews/2026-12-22-it-dashboard-layout-code-r1.md |
| CODE r2 | – | codex:gpt-6-luna (medium) | ui.md fix | codex exec -s read-only -c approval_policy=never | 0 | APPROVED; docs/reviews/2026-12-22-it-dashboard-layout-code-r2.md |
| T6 | T6 | claude:claude-opus-5-5 (QA) | ecded199 | /tmp/itdash/qa.py, shot.py | 0 | BB1–BB11 PASS; no page error |
| T7 | T7 | claude:claude-opus-5-5 (QA) | – | QA checklist docs/qa/README.md | 0 | docs/qa/2026-12-22-it-dashboard-layout.md Result PASS |
| QA final r1 | – | codex:gpt-6-luna (medium) | 2d3c2186 | codex exec -s read-only -c approval_policy=never | 0 | REVISE: F1 accepted (head wording), F2 rejected with test lines; docs/reviews/2026-12-22-it-dashboard-layout-qa-r1.md |
| QA final r2 | – | codex:gpt-6-luna (medium) | report fix | codex exec -s read-only -c approval_policy=never | 0 | APPROVED; docs/reviews/2026-12-22-it-dashboard-layout-qa-r2.md |
| lessons close-out | – | claude:claude-opus-5-5 | – | lessons.ts check | 0 | L223 (web .env breaks tests), L224 (ChartStyle FSEC002). No lesson: missed gaps test (L055 exists; plan did not apply it), chart band width (design correction found by the planned visual check) |
| final verify | – | claude:claude-opus-5-5 | 073c1d81 | check:bun; web gate; test:ui; build; partition test; check-parity --strict; check:security; bun audit | 0 each | logic 116 files / 855; ui 81 files / 758; build 0, client dashboard chunk 404.62 kB (115.62 kB gzip); partition 1 pass; parity 0/0; security PASS (33 files); audit 2 moderate (minimatch under apps/api, existed before) |
| CI r1 | – | GitHub Actions | 35a9ecdb | SOP Gate run 50879278692 | 1 | frontend-gate verify-greps [6g] DS-S01: `rounded-[2px]` at workload-card.tsx:56-57; backend-migration Docker Hub rate limit (infrastructure) |
| fix DS-S01 | fe | claude:sonnet | 01040b59 | verify-greps; test:ui src/test/ticket; tsc | 0 each | 0 hits; 33 files / 375 tests |
| fix DS-S01 ui | fe | claude:claude-opus-5-5 | b1854510 | verify-greps --include-ui; test:ui src/test/ticket; tsc | 0 each | chart.tsx 2 hits fixed; 33 files / 375; lesson L225 |
| CODE r3 (delta) | – | codex:gpt-6-luna (medium) | b1854510 | codex exec -s read-only -c approval_policy=never | 0 | APPROVED; docs/reviews/2026-12-22-it-dashboard-layout-code-r3.md |
