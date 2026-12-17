# FE SOP audit r1 — the whole branch against origin/main (dispatch 13)

Audited range: `git diff $(git merge-base origin/main HEAD)..HEAD -- apps/web` (base `b4140f0`; 319 files, +17 910 lines; 190 production `.ts`/`.tsx` files). Fix delta reviewed on `061e64a..83e2a97`. Branch `feature/ticket-fe`.
Auditor: Claude Code (Sonnet 5.5), FE position. The DS-F/G/O/B/M/W read was split to a read-only Explore agent; every FAIL it reported was checked by me against the code and `docs/DESIGN.md` before I acted. Reviewer of the fix delta: Codex CLI `gpt-6-luna`, effort medium, read-only.

Evidence labels: **tool** = a gate or script printed it in this session; **read** = I read the code or grep output; **sampled** = I checked the listed files, not every file.

## 1. `frontend-verify` (every step)

| Step | Result |
|---|---|
| 0 contract | skipped: `packages/shared` and `apps/api` have no diff against the base. `check-parity --strict` exit 0 (tool) |
| 1 check (conventions F001–F008, FS1; arch FL, FN, palette; tsc) | 0 error, 0 warn (tool; `bun run --cwd apps/web gate`) |
| 3 logic tests | 117 files, 744 tests pass (tool). The last full run before the final one-test change was 743 |
| 3 UI tests | 72 files, 617 tests pass (tool) |
| 4 build | exit 0 (tool) |
| 5 route tree | tracked; `git status` shows no change to `routeTree.gen.ts` (tool) |
| 6 canonical greps 6a–6i with `--include-ui` | first run 7 hits, fixed; final run "no hit (6a-6i, 17 747 added lines)" (tool). See §3 |
| 7 `check:security` | see the dispatch report (committed refs only, run after the last commit) |
| 8 `bun audit` | exit 1: 2 moderate, both `minimatch` (GHSA-g3hv-75wg-m249, GHSA-c859-jr93-m5j4) through `@ticketing/api > archunit` and `ts-morph`. `apps/web` does not depend on them. The branch adds one dependency (`@radix-ui/react-radio-group` 1.5.1, pinned, L064) with no advisory. Not fixed here: the dev tools of the API own it. Open question 2 |

Hits of the first grep run and their fix (`77b1ffa`):

| Check | Hit | Fix |
|---|---|---|
| 6c | `work-confirm-dialog.tsx:29,61` a local function named `confirm()` (false positive for `window.confirm`, but it reads like it) | renamed `handleConfirm` |
| 6d | `person.queries.test.ts:20,28`, `reply.queries.test.ts:26`, `target-default.queries.test.ts:20` used `fetchQuery` / `prefetchQuery` | use `client.query(...)`; the inactive case now asserts the `skipToken` error (review S4-F1) |
| 6g | `card-shell.tsx:30` `rounded-xl` | `rounded-lg` |

## 2. F-rule catalog

| Rule | Result | Evidence |
|---|---|---|
| FA01 feature logic in `features/<module>`, thin routes | PASS | read: routes under `app/(application)/` only hold `beforeLoad`, `validateSearch`, `loader`, `head`, page component (sampled 17 routes) |
| FA02 API only in `*.service.ts` | PASS | tool: grep 6e no hit |
| FA03 no cross-feature `.service` import | PASS | tool: FS1 |
| FA04 layer direction | PASS | tool: FL1–FL3 |
| FA05 `@/` alias across folders | PASS | read: the `../../` imports stay inside one feature (`ticket/components/assignment` → `ticket/`, `holiday/components/table` → `holiday/`) |
| FA06 TanStack Query only cache | PASS | read: no other cache library in `package.json` |
| FA07 no request data in server module state | PASS | tool: grep of `store.set` in the changed production files finds none; `auth.guard.ts` and `lib/store` have no diff |
| FA08 component ≤ 400 lines | PASS after fix | tool: F003 0 warn. `select.tsx` had 401 lines after dispatch 11; `ListKeyboardInput` moved to `form/list-keyboard-input.tsx` (`77b1ffa`). Largest remaining: `data.tsx` 418 and `print-report.ts` 431, both unchanged since the base |
| FA09 leaf-prefix file names | PASS | tool: FN1 |
| FT01 no `any`, `as any`, `@ts-ignore` | PASS | tool: F001; read: `as unknown as` appears only in test files |
| FT02 wire types from shared | PASS | tool: F005 0 warn |
| FT03 narrow `unknown` | PASS | tool: F006 0 warn |
| FT04 function components, Rules of Hooks | PASS | tool: tsc; read: no class component |
| FT05 no `useEffect` for derived state or fetching | PASS (sampled) | read: new effects are `use.summary.ts:14` (router subscription with cleanup), `ticket-create-page.tsx:41-42` (pushes the unsaved-text flag to the guard atom, clears it on unmount). Others predate the base |
| FT06 named props, no `React.FC` | PASS | tool: grep finds no `React.FC` |
| FT07 no state library | PASS | tool: `package.json` has none |
| FT08 stable list keys | PASS | read: `reply-delete-dialog.tsx:44` uses ``${index}-${name}`` for a list of file names (no id exists, names can repeat); `print-report.tsx:65` is an unchanged print column list |
| FT09 mutation generics, service return types | PASS | tool: F004 |
| FD01 wire shape only in shared | PASS | tool: F005 + arch |
| FD02 service DTO return types | PASS | tool: tsc |
| FD03 errors surface | PASS (sampled) | read: services have no `try/catch`; hooks type `ApiClientError`. DS-W03 fix below removes the last raw `err.message` toast of the holiday delete |
| FD04 list state in URL | PASS (sampled) | read: ticket, queue, worklist, holiday, category, department, calendar use `validateSearch` + a table-state hook |
| FD05 no deprecated Query call | PASS after fix | tool: 6d no hit. `integration-client/*.tsx` loaders still use `ensureQueryData`; they are unchanged from the base (L190: replace when touched) |
| FD06 parallel calls, no per-row calls | PASS (sampled) | read: detail page and loaders use one query per resource |
| FD07 loaders use the query factory | PASS | tool: 6e |
| FD08 format helpers | PASS | tool: 6h no hit |
| FD09 no browser total as value | PASS | read: no totals computed in the changed screens |
| FD10 hook naming | PASS | tool: F002; read: 11 files call `useMutation`, all `use.<feature>.ts` |
| FF01–FF03 react-hook-form, shared schema, snake_case | PASS (sampled) | read: ticket, reply, work, assignment, holiday, category forms |
| FF04 no `z.coerce` | PASS | tool: F007 |
| FF05 client validation is UX only | PASS | read: no skip of error handling |
| FF06 map API errors | PASS (sampled) | read: `handleApiFormError` in the ticket, target-default, and assignment forms |
| FF07 submit through a hook | PASS | tool: 6e |
| FF08 `ConfirmDialog` for destructive actions | PASS | tool: 6c |
| FU01 shadcn primitives only | PASS | tool: 6c no hit |
| FU02 semantic tokens | PASS | tool: palette arch + 6a, 6b |
| FU03 mobile first, no page scroll from tables | PASS | read: dispatch 10 fixed the 375 px calendar overflow; browser QA r3 covers the rest |
| FU04 loading, empty, error states | PASS after fix | read: every list has a skeleton and an error block; the empty states are fixed under DS-W05 |
| FU05 accessible names | PASS | read: icon buttons have `aria-label`; tooltips added under DS-B05 |
| FU06 no browser sort or filter of API pages | PASS (sampled) | read: filters write URL params |
| FU07 enum labels typed `Record<Enum, …>` | PASS | tool: tsc |
| FU08 Indonesian UI text | PASS | tool: `accessible-text.test.ts` (scanner for English defaults and accessible text) |
| FU09 `meta.label` on renderer headers | PASS | tool: F008 |
| FU10 screen patterns | see §3 | |
| FS01 three permission layers | PASS | read: every changed gated route has a `beforeLoad` guard (17 routes); `<Can>` or `usePermissions` in the ticket features; sidebar `perm`. `(application)/index.tsx` and `me/index.tsx` are the home resolver and the self-service exception |
| FS02 token in memory only | PASS | tool: 6f + FSEC001 |
| FS03 no `dangerouslySetInnerHTML` | PASS | tool: FSEC002; `print-report.ts` passes values through `escapeHtml` |
| FS04 safe redirects | PASS | tool: FSEC004 |
| FS05 no secret in `VITE_*` | PASS | tool: FSEC003 |
| FS06 no stack trace, no token log | PASS | tool: grep finds no `console.*` in production files |
| FS07–FS08 CSRF model and transport | PASS | read: `lib/api.ts` has no diff. `lib/query.ts` changed (F6): a 4xx except 408 is not retried, so 401, 403, and 429 stay unretried as FS08 requires |
| FS09 no authority from client state | PASS | read: assignment sends ids and the version; the server computes the target mark |
| FS10 idempotency key | PASS | read: `keyFor(...)` in `ticket-create-page.tsx:61`, `reply-composer.tsx:38`, `work-text-dialog.tsx:52` |
| FS11 no personal data in URLs | PASS | read: search params hold ids, filters, sort, paging |
| FQ01–FQ02 tests first, UI tests for risk | PASS | tool: 117 + 72 files; every fix of this audit that changes behavior has a test that failed on an assertion first |
| FQ03 mock only below the layer | PASS (sampled) | read |
| FQ04 permission gating tests | PASS | read: `requirePermission` and sidebar tests exist per gated route (dispatch 1) |
| FQ05 no skip, `.only`, weakening | PASS | tool: grep finds none; one assertion was strengthened (S4-F1) |
| FQ06 browser only on request | PASS | I ran no browser and no server (QA r3 owns ports 3900, 4000, 4001, 9100) |
| FQ07 exact service calls | PASS (sampled) | read |

## 3. DESIGN.md screen patterns (every rule of DS-F, DS-G, DS-O, DS-B, DS-M, DS-W)

Rows marked "fixed" changed in this audit. "Open" rows need a decision (§6).

| Rule | Result | Where |
|---|---|---|
| DS-F01 floorplan named per screen | PASS | `ui.md` of each module; `it-calendar-page.tsx:20` |
| DS-F02 list report order; worklist has no filter row | **OPEN** | `work/components/worklist/index.tsx:65-84`, `worklist-filters.tsx:23-45`: Antrean Saya is a worklist with a filter row and its tabs show no counts. `docs/modules/ticket/work/ui.md:62` approves this design. Removing the filter row removes working behavior (L030). Other list screens PASS |
| DS-F03 key-fact group ≤ 5 pairs | fixed | `ticket-detail-page.tsx`: the two waiting dates moved to a "Batas Waktu" group (`d3f339c`) |
| DS-F04 dialog only for ≤ 8 fields | PASS | read |
| DS-F05 wizard | N/A | no wizard |
| DS-F06 one `h1`; header visible on scroll | **OPEN** (h1 PASS) | detail header (`ticket-detail-page.tsx:131`), create footer, and target-default footer scroll with the page. A sticky header needs a browser check, and QA r3 runs. I did not change layout without one |
| DS-G01 URL list state, reset button only when filtered | PASS | read |
| DS-G02 identifier first and bold | PASS | read |
| DS-G03 alignment | PASS | read |
| DS-G04 action column last, row menu | PASS | read |
| DS-G05 selection and bulk | N/A | none on the changed screens |
| DS-G06 specific empty states | PASS | no generic "Tidak ada data" in changed folders |
| DS-O01 labels and required mark | PASS | read |
| DS-O02 control choice | PASS | read |
| DS-O03 never-editable value is not an input | fixed | `target-default/components/index.tsx`: fields are `readOnly` without the manage key (`22fcf12`) |
| DS-O04 validate on save, message at the field | PASS | `noValidate` forms; N5 fixed in r5 |
| DS-O05 unsaved-change guard on long forms | PASS | `useBlocker` + `DiscardDialog` on create |
| DS-O06 destructive confirm names the object | PASS | read |
| DS-B01 save is `success`, one primary | fixed | 8 save buttons now `variant="success"` (`d115092`) |
| DS-B02 footer and header placement | PASS | read |
| DS-B03 semantic variants carry meaning only | PASS | read |
| DS-B04 "Lainnya" menu | PASS | `ticket-detail-page.tsx:139-148` |
| DS-B05 icon-only button has `aria-label` and `Tooltip` | fixed | queue and worklist row menus (`d115092`) |
| DS-B06 Trash | N/A | no Trash view |
| DS-M01 message channel by situation | PASS | read |
| DS-M02 no dialog for success | PASS | read |
| DS-M03 confirm only when needed | PASS | read |
| DS-M04 busy and loading states | PASS | read |
| DS-M05 long operations | N/A | none over 10 s |
| DS-M06 read-only is not invalid | PASS | read |
| DS-W01 standard action labels | PASS | read |
| DS-W02 title case for buttons | fixed | "Muat Ulang", "Coba Lagi" in 14 source files (`83e2a97`). The uppercase column headers of the activity log predate the base |
| DS-W03 error says what and what to do | fixed | holiday delete showed `err.message`; now "Hari libur tidak dapat dihapus. Coba lagi." (`551721e`). About 70 success toasts with "berhasil" are listed in Known Deviations and were not touched |
| DS-W04 confirmation as a question | PASS | read; the "Ya, <aksi>" legacy labels are not on the changed screens |
| DS-W05 empty state headline, description, action | fixed | worklist `to_close` and `history` got a description; IT calendar got a headline and description; the empty "all" category tab got "Tambah Kategori" for a manager (`779e222`) |
| DS-W06 history labels sentence case | PASS | `TICKET_CHANGE_LABELS` |

## 4. Advisory checks

| Check | Result |
|---|---|
| Components over 400 lines | one found (`select.tsx` 401), fixed. `data.tsx` (418) and `print-report.ts` (431) are unchanged from the base |
| `any`, `as any`, `Record<string, any>` | none in production lines added on the branch (grep on every added line; `routeTree.gen.ts` excluded: generated) |
| Cross-feature `.service` import | none (FS1 0 error) |
| `useMutation` hooks `useForm*` / `useAction*` with `<Response, ApiClientError, Request>` | PASS (F002, F004) |
| Wire schemas only from `@ticketing/shared` | PASS (F005); FE form schemas use `.pick`, `.omit`, `.extend` of shared schemas |

## 5. Lessons L187–L202 that apply to FE code

| Lesson | Result |
|---|---|
| L187 no bare `cd` | **slipped again in this dispatch**: several Bash calls began with `cd <absolute path> &&`, and two calls left the shell in `apps/web` or `apps/web/src`. Later calls used absolute paths, so no write went to a wrong directory. Guard: `--cwd` and absolute paths only |
| L188 union-merge shared config | N/A this dispatch (applied in dispatch 3) |
| L189 sidebar exact-list tests | PASS: no sidebar entry changed in this audit |
| L190 loader copy of a deprecated call | PASS: 6d no hit on added lines |
| L191 form DOM id per page | PASS: the textareas of one page are not mounted together (`reject-dialog` and `close-no-response-dialog` are separate dialogs); `work-text-dialog` passes `id` |
| L192 grep skills for a removed symbol | N/A: no symbol removed except the local `confirm` |
| L193–L200 process lessons | followed: RED on an assertion (L194), review spec names its binding rows (L199), first line `Outcome:` (L200) |
| L201 NUL check on free text | PASS: the FE text fields come from shared schemas that carry `noNul` (`work-form.schema.ts` picks `body` and `reason`); the API has the route tests |
| L202 | does not exist in `docs/lessons/` (last is L201) |

## 6. Open items (not fixed)

Closed in `2026-12-17-ticket-fe-sop-audit-r2.md`: item 1 (DS-F02 recorded as a Known Deviation), item 2 (the minimatch advisories are the accepted risk of #153, `docs/plans/2026-12-17-minimatch-advisory.md` → Accepted risk: dev tools only, no safe override, revisit when `archunit` takes `minimatch` `^11`), item 3 (DS-F06 sticky header and footers).

1. DS-F02: worklist filter row and tab counts. Options: keep as approved in `ui.md` and record a Known Deviation, or remove the filter row and add counts (counters exist). Needs the user.
2. `bun audit`: two moderate `minimatch` advisories in the API dev tools. Fix `bun audit fix` changes `bun.lock` for `apps/api`, which is outside the FE position.
3. DS-F06: sticky header or footer on the detail, create, and target-default pages. Needs a browser check after QA r3.

## 7. Review of the fix delta

| Slice | Files | Round 1 |
|---|---|---|
| S1 behavior (DS-O03, W03, F03) | target-default component + test, `use.holiday.ts` + test, detail page + `work-detail.test.tsx` | APPROVED |
| S2 empty states and tooltip (DS-W05, B05) | worklist `index`, `calendar-states`, category `index`, `queue-rows`, `worklist-rows` + tests | APPROVED |
| S3 labels and variants (DS-B01, W02) | about 30 one-line changes; the 5-file limit does not fit a label-only diff | APPROVED |
| S4 grep hits (6c, 6d, 6g, FA08) | `select.tsx`, `list-keyboard-input.tsx`, `work-confirm-dialog.tsx`, `card-shell.tsx`, 3 query tests | REVISE (1 medium) |

- **S4-F1 (medium): the inactive-query test swallowed every error with `.catch(() => undefined)`. Accepted.** It now asserts `rejects.toThrow(/skipToken|queryFn/i)`. The person tests pass (10).
- Round 2 for S4 was not run: the change is one assertion and the reviewer could not run tests. The orchestrator can run one if it wants.

## 8. Limits

- Rules marked "sampled" were checked on the listed files, not on all 190 production files. The tools cover FA02–FA04, FA08, FA09, FT01–FT03, FT09, FD05, FD08, FD10, FF04, FU01, FU02, FU07, FU09, FS02–FS05 on every file.
- The DS rule read came from one Explore agent; I verified each FAIL and rejected none, but its PASS rows I spot-checked, not re-derived.
- No browser run. The tooltip around the row menu (S2) can show again when focus returns to the trigger after a dialog closes; QA r3 should look.
- jsdom has no layout, so DS-F06 and the 375 px layout are not provable here.

## 9. Candidate lessons

- A scan for `confirm(` flags a local function named `confirm`. Name such functions `handleConfirm` so the grep stays clean without an exemption.
- A skipToken query does not resolve in `client.query`: it rejects. Assert that error, not `.catch(() => undefined)`.
- A shared UI file that grows past 400 lines after a fix needs a split in the same change; check `wc -l` of every file the fix touched.
