# CODE review r2: fe-fiori-foundation, whole branch (O7)

Reviewed commit: 2bc9d2a7 · Delta: f51a4801..2bc9d2a7 · Stage: CODE whole branch, round 2 (also the workflow-docs review)
Earlier findings: [code branch r1](2026-12-24-fe-fiori-foundation-code-branch-r1.md)

Reviewers. The first launch (AGY, slices X1 and X2) stopped with `RESOURCE_EXHAUSTED (code 429)` and no reply (L237). The user chose Codex CLI on the Pro/Max account for the rest. A builder never reviews its own code, so the delta was split by author:

- C1a, C1b: the Claude-written files (3 skills, DESIGN.md, 3 module `ui.md`, lessons L232–L236, the plan). Reviewer Codex CLI `gpt-6.2-sol`, effort medium, `codex exec -s read-only -c approval_policy=never`, `CODEX_HOME` of the Pro/Max login. User answer 2026-12-24.
- X1b: the Codex-written files (`tabs.tsx`, `menu-search.tsx`, the fe security evidence). Reviewer AGY `gemini-4-neon-high`, `--mode plan --sandbox`, after the quota reset.

Diffs: `/tmp/fe-fiori/branch-r2c/review-2bc9d2a7-C1a.diff`, `…-C1b.diff`, `/tmp/fe-fiori/branch-r2/review-2bc9d2a7-X1b.diff`

Verdict: APPROVED. C1a, C1b, and X1b APPROVED. Every accepted r1 finding is closed; QA Q1 and Q2 are approved. 8 low open.

## Dispositions

All 8 low accepted. A scope-limited round 3 checks the fix diff (`orchestrator/references/review-loop.md` step 7).

- C1a F1: accepted. The L055 line says "outside the module" again, within 20 words.
- C1a F2: accepted. The skill and the ticket edit dialog line name the `busy` case.
- C1a F3: accepted. The DESIGN note limits "card and background only" to `--input` and `--ring`.
- C1a F4: accepted. Holiday row 91 is split.
- C1b F1: accepted. L234 and L235 titles are commands.
- C1b F2: accepted. The plan uses `CODEX_HOME="$HOME/.codex"`; `~` after `=` is not expanded.
- C1b F3: accepted. The two interim QA rows use stage `verify`.
- X1b F1: accepted. Fix owner: the fe worker (its evidence file `Scope:` line).

Lessons: L237 (the quota stop). No lesson for the 8 low: wording slips.

## Reviewer reply C1a

Verdict: APPROVED
Summary: [Certain] Delta C1a menindaklanjuti W1 F1–F5 dan W2 F1–F6 pada `2bc9d2a7`. Empat temuan berderajat rendah masih terbuka, termasuk cakupan pencarian L055 dan dua deskripsi perilaku yang perlu diperjelas.

Findings:
- id: F1
  severity: low
  rule: L055
  path: .agents/skills/feature-plan/SKILL.md:207
  evidence: Frasa “external tests and screens” tidak menyebut batas modul. L055 di `docs/lessons/README.md:82` secara eksplisit mencakup tes di luar modul.
  fix: Gunakan “Before writing the table, grep tests and screens outside the module for each renamed label, removed symbol, or changed token.”
- id: F2
  severity: low
  rule: DS-O05
  path: .agents/skills/frontend-forms/references/server-errors-and-dialogs.md:115
  evidence: Panduan menyebut bahwa Escape, X, atau Batal membuka konfirmasi pada dialog dengan perubahan, atau menutup dialog tanpa perubahan. `use-discard-guard.tsx:11–15` menghentikan kedua tindakan saat `busy`. Deskripsi pada `docs/modules/ticket/ui.md:179` juga melewatkan kondisi itu.
  fix: Tambahkan kondisi `busy` pada kedua dokumen. Jelaskan perilaku berdasarkan `dirty` setelah operasi penyimpanan selesai.
- id: F3
  severity: low
  rule: -
  path: docs/DESIGN.md:892
  evidence: “That script checks `card` and `background` only” berlaku untuk `--input` dan `--ring`. ADR 0028 baris 157–158 juga mengukur teks destruktif pada `muted` langsung di Appendix.
  fix: Batasi klaim tersebut pada pemeriksaan `--input` dan `--ring`. Atribusikan rasio `muted` untuk kedua token itu ke amandemen ADR.
- id: F4
  severity: low
  rule: STE-7
  path: docs/modules/holiday/ui.md:91
  evidence: Kalimat deskriptif dari “While it is empty” hingga “when none is picked” berisi 26 kata. Batasnya 25 kata.
  fix: Bagi kalimat menjadi dua. Gunakan satu kalimat untuk tanggal mulai yang sudah dipilih dan satu untuk bulan default.

Coverage: Delta C1a pada ketiga file skill, `docs/DESIGN.md`, serta UI holiday, ticket assignment, dan ticket edit. Saya memeriksa W1 F1–F5 dan W2 F1–F6 terhadap implementasi terkait, ADR 0028, standar penulisan, templat lesson, dan format ledger pada §7.

Limitations: Saya menggunakan diff tersimpan dan cuplikan checkout yang diberikan. Saya tidak menjalankan Git, tes, atau gate. Tiga file karya Codex dan temuan W3 berada di luar cakupan.
## Reviewer reply C1b

Verdict: APPROVED
Summary: [Certain] Delta C1b di `2bc9d2a7` menutup W3 F2, F3, dan F5. Semua judul memenuhi batas lima kata dan kedua path lokal sudah diganti. Tiga temuan rendah tersisa pada bentuk judul, portabilitas perintah, dan pencatatan QA.

Findings:

- id: F1
  severity: low
  rule: W3 F1
  path: docs/lessons/L234-no-pipe-in-plan-cell.md:1, docs/lessons/L235-area-rule-lists-folder.md:1
  evidence: Perbaikan W3 F1 meminta judul berbentuk perintah. `No pipe in plan cells` berbentuk frasa, dan `Area rules list the folder` berbentuk pernyataan.
  fix: Gunakan `Avoid pipes in plan cells` dan `List folders for area-wide rules`.
- id: F2
  severity: low
  rule: W3 F6
  path: docs/plans/2026-12-24-fe-fiori-foundation.md:547, docs/plans/2026-12-24-fe-fiori-foundation.md:576
  evidence: Pada Bash dalam mode POSIX, `env CODEX_HOME=~/.codex` meneruskan `~/.codex` secara literal karena penetapan itu merupakan argumen untuk `env`.
  fix: Gunakan `env CODEX_HOME="$HOME/.codex"` di kedua contoh perintah.
- id: F3
  severity: low
  rule: docs/ai-development-flow.md §7
  path: docs/plans/2026-12-24-fe-fiori-foundation.md:608, docs/plans/2026-12-24-fe-fiori-foundation.md:613
  evidence: Baris `qa` untuk `black box pre-check` dan `Q1, Q2 recheck` mencatat hasil. Keduanya belum menyebut laporan QA yang diwajibkan oleh §7.
  fix: Gunakan `verify` untuk kedua pemeriksaan antara. Gunakan `qa` untuk baris yang menyebut laporan QA dan hasilnya.

Coverage: Delta enam file mencakup judul L232–L236 serta bagian Execution Context dan Ledger yang berubah. Pemeriksaan mencakup disposisi W3 F1–F3, F5, dan F6, hitungan temuan FE r1, template pelajaran, standar penulisan, format ledger §7, serta referensi kode pada `use-discard-guard.tsx`, `form-label.tsx`, `styles.css`, `assignment-dialog.tsx`, dan `ticket-edit-dialog.tsx`.

Limitations: Pemeriksaan hanya-baca memakai diff tersimpan dan file checkout. Riwayat SHA dan hasil pemeriksaan runtime mengikuti catatan yang disediakan. Git, tes, dan gate tidak dijalankan. W3 F4 dan tiga file karya Codex berada di luar cakupan.
## Reviewer reply X1b

Verdict: APPROVED
Summary: [Certain] Both QA fixes in slice X1b satisfy plan D2, WCAG 2.4.7 / 1.4.3, and `frontend-dev-flow/references/rules.md`: `TabsTrigger` and `TabsContent` use the full-opacity 2px `focus-visible:ring-2 focus-visible:ring-ring` style (`rounded-md` on `TabsContent`), and the selected `MenuSearch` context line switches to `text-accent-foreground` on `bg-accent` (7.80:1; unselected 5.60:1). The security evidence update preserves all required labels, passes the writing standard, and accurately reflects the route/endpoint permission checks (`ticketReadAll`), navigation permission filter, and token contrast math, with one low-severity staleness finding on the `Scope:` header.

Findings:
- id: F1
  severity: low
  rule: -
  path: docs/reviews/2026-12-24-fe-fiori-foundation-fe-security.md:4,59-65
  evidence: The delta updates `Re-review:` (lines 59–65) to source commit `78f6115b` (`git diff --check 4caa6872..78f6115b -- apps/web`, QA fix diff `fef74d09..78f6115b` touching `tabs.tsx` and `menu-search.tsx`), while `Scope:` at line 4 still ends at `6b83a50b` (`` `git diff 4caa6872..6b83a50b -- apps/web` (74 files) ... CODE r1 re-review: `git diff b377488a..6b83a50b -- apps/web` (13 files) ``) and omits the QA Q1/Q2 re-review range. `scripts/check-security-quality.ts` (`validateEvidence`) still passes because `Scope:` names `apps/web`.
  fix: Update `Scope:` at line 4 to the latest source commit `78f6115b` (with updated file count) and append the QA Q1/Q2 re-review diff `fef74d09..78f6115b` (2 files).

Coverage:
- Delta diff: [review-2bc9d2a7-X1b.diff](file:///tmp/fe-fiori/branch-r2/review-2bc9d2a7-X1b.diff) (lines 1–65, complete).
- Round 1 record and dispositions: [2026-12-24-fe-fiori-foundation-code-branch-r1.md](file:///Users/mandalika/Documents/Mandalika/ticketing/docs/reviews/2026-12-24-fe-fiori-foundation-code-branch-r1.md) (lines 1–208, complete).
- Slice X1b files (all 3 opened in full):
  - [menu-search.tsx](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/web/src/components/layout/menu-search.tsx) (lines 1–125; checked `CommandItem` `group` scoping, `group-data-[selected=true]:text-accent-foreground`, WCAG 1.4.3 luminance ratios from `styles.css`, and navigation permission flow).
  - [tabs.tsx](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/web/src/components/ui/tabs.tsx) (lines 1–53; checked `TabsTrigger` and `TabsContent` focus rings against plan D2, DS-A01, DS-A02, DS-S01, DS-N05, and FU01/FU02/FU05).
  - [2026-12-24-fe-fiori-foundation-fe-security.md](file:///Users/mandalika/Documents/Mandalika/ticketing/docs/reviews/2026-12-24-fe-fiori-foundation-fe-security.md) (lines 1–85; checked `frontend-security-review` evidence format, `check-security-quality.ts` label parsing, `writing-standard.md` sentence rules, and factual claims on `ticketReadAll`, navigation filtering, and contrast ratios).
- Cross-checked source and standard files: [command.tsx](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/web/src/components/ui/command.tsx) (lines 1–176), [dialog.tsx](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/web/src/components/ui/dialog.tsx) (lines 1–150), [button.tsx](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/web/src/components/ui/button.tsx) (lines 1–77), [input.tsx](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/web/src/components/ui/input.tsx) (lines 1–21), [textarea.tsx](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/web/src/components/ui/textarea.tsx) (lines 1–18), [select.tsx](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/web/src/components/ui/select.tsx) (lines 1–150), [styles.css](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/web/src/styles.css) (lines 1–150), [use.navigation.ts](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/web/src/components/layout/use.navigation.ts) (lines 1–31), [queue/index.tsx](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/web/src/features/ticket/components/queue/index.tsx) (lines 1–126), [assignment.tsx](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/web/src/app/(application)/ticket/assignment.tsx) (lines 1–26), [ticket.route.ts](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/api/src/modules/application/ticket/ticket.route.ts) (lines 1–136), [2026-12-24-fe-fiori-foundation.md](file:///Users/mandalika/Documents/Mandalika/ticketing/docs/plans/2026-12-24-fe-fiori-foundation.md) (lines 1–613; BR1–BR14, AC1–AC23, D2, and ledger), [rules.md](file:///Users/mandalika/Documents/Mandalika/ticketing/.agents/skills/frontend-dev-flow/references/rules.md) (lines 1–140), [design.rules.json](file:///Users/mandalika/Documents/Mandalika/ticketing/docs/design.rules.json) (lines 1–300), [writing-standard.md](file:///Users/mandalika/Documents/Mandalika/ticketing/docs/conventions/writing-standard.md) (lines 1–100), [frontend-security-review/SKILL.md](file:///Users/mandalika/Documents/Mandalika/ticketing/.agents/skills/frontend-security-review/SKILL.md) (lines 1–222), [verify-greps.ts](file:///Users/mandalika/Documents/Mandalika/ticketing/.agents/skills/frontend-verify/scripts/verify-greps.ts) (lines 1–150), and [check-security-quality.ts](file:///Users/mandalika/Documents/Mandalika/ticketing/scripts/check-security-quality.ts) (lines 1–300).

Limitations:
- Read-only review per tool rules; no shell commands, `git` checks, tests, gate scripts, or browser runs were executed. Commit SHAs (`fef74d09`, `78f6115b`, `4f7e844a`, `2bc9d2a7`), gate outputs (web gate, `test:ui` 777/777, `verify-greps`, `git diff --check`), and the inspector tab-walk recheck at 390/768/1280px rely on the orchestrator and evidence reports.
- Claude-written docs, skills, lessons, and plan updates in the same round 2 commit range belong to Codex's sibling slice and were not reviewed here.

## AGY quota error (X1, X2 first launch)

```text
error: Individual quota reached. Please upgrade your subscription to increase your limits. Resets in 1h20m41s.
AGY_ERROR: {"short_error":"RESOURCE_EXHAUSTED (code 429): Individual quota reached. Please upgrade your subscription to increase your limits. Resets in 1h20m41s.","status":"RESOURCE_EXHAUSTED","error_code":429,"code_kind":"http","retryable":true,"error_id":"72161560-fc66-481a-9aad-d7f74c4611cb-33"}
```
