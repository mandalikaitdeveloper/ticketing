# Frontend security evidence — ticket-target-start (FE, tasks T14 to T16)

Date: 2026-12-18 · Reviewer: claude:sonnet-5.5 (the builder, self-review of position FE, checkpoint launch) · Base: `a8e4f07` (merge base), source commits `c79395e`, `de55528`, `94867aa`.

Skill: frontend-security-review
Scope: apps/web/src/features/ticket (`assignment-form.schema.ts`, `components/assignment/assignment-dialog.tsx`, `components/ticket-detail-page.tsx`, `components/ticket-history.tsx`, `ticket.labels.ts`, `ticket.queries.ts`, `ticket.service.ts`, `use.ticket.ts`) and its tests in apps/web/src/test/ticket
Findings: 3, none must fix. F1 (low, FS09, FD06) apps/web/src/features/ticket/components/assignment/assignment-dialog.tsx:121,135: the dialog sends one proposal request after each complete change of priority, start mode, start date, or start time, with `staleTime: 0`. A person who edits the start many times sends many reads. The guards are the sequence counter (a stale answer never applies), the server rate limiter (assignment BR31), and the IT Admin gate of the route. F2 (info, FS01, FF05) apps/web/src/features/ticket/use.ticket.ts:30-32,72 and the assign, reassign, and change-priority services: the route side cannot be checked in this worktree, because the backend track is built in parallel. These items are "verify after merge" (list in Re-review). F3 (low, FS09, FF05) apps/web/src/features/ticket/components/assignment/assignment-dialog.tsx:88,159,170: the order check, the `change_start` gating, and the unchanged-start rule read the `ticket` prop of the opener. After another admin edits the ticket, the prop is stale until the next refetch. The server refuses the stale write: the version check (409, AC92, AB20) comes first, then the `change_start` check and the database CHECK `tickets_planned_start_order`. The dialog already closes and reloads on a 409.
Remediation: F1 proposed fix, optional: wrap `propose()` in a 300 ms debounce only if the QA load run shows a 429 during start edits. No code change is needed now. F2 proposed fix: the whole-branch CODE review after the merge checks the five route items of Re-review against the real routes. F3 proposed fix: none. The server is the authority, and the 409 recovery exists (`assignmentFormError`, `useTicketMutationFeedback.recover`). Disposition of F1 to F3 belongs to ARC.
Re-review: not run in this launch, because a checkpoint fixes nothing. The route-side items to verify after the backend merge: (1) `POST /assign`, `/reassign`, `/change-priority`, and `GET /target-suggestion` keep `requirePerm(ticketing:ticket:assign)` and `validate(...)` with the shared schemas; (2) `start_mode: "now"` stores the server time of the request and never a client time; (3) a start on a started ticket answers 409 before any field rule (AC87); (4) the 422 order rule (step 4b-4) and the database CHECK refuse a finish that is not after the start; (5) `GET /tickets/:number` and `/changes` answer `planned_start_at` only inside the reader scope (AB19, AB21). Commands run in this launch, from the repo root: `bun run --cwd apps/web typecheck` (exit 0), `bun run --cwd apps/web check:conventions` (0 error, 0 warn), `bun run --cwd apps/web check:arch` (4 files, 10 tests passed), `bun run check:parity` (0 error, 0 warn), `bun run --cwd apps/web test:logic src/test/ticket` (255 passed), `bun run --cwd apps/web test:ui src/test/ticket` (311 passed). The `check:security` scan output is in the Scan section.

Status: PASS

## Entry points reviewed: 4

1. Assign dialog: `AssignmentDialog action="assign"` → `useFormTicketAssign` → `ticket.service.assign` → `POST /api/app/tickets/:number/assign` → `ticketing:ticket:assign`.
2. Reassign dialog: `AssignmentDialog action="reassign"` → `useFormTicketReassign` → `ticket.service.reassign` → `POST .../reassign` → `ticketing:ticket:assign`.
3. Change priority dialog: `AssignmentDialog action="change_priority"` → `useFormTicketChangePriority` → `ticket.service.changePriority` → `POST .../change-priority` → `ticketing:ticket:assign`. The three dialogs also read `GET .../target-suggestion` through `useTicketTargetSuggestion` → `ticket.service.targetSuggestion` (same key).
4. Ticket detail and history: `TicketDetailPage` → `useTicket` → `GET .../:number`; `TicketHistory` → `useTicketChanges` → `GET .../:number/changes` (reader keys, own scope).

## Checklist walk

- Authorization (FS01): no route, no sidebar entry, and no `<Can>` changed. The dialogs open from the existing `adminActions` list, which needs `allowed_actions` and `has(perm)`. The start inputs show only for `assign` or with `change_start` in `allowed_actions`; that is UX. The server owns the rule. Keys come from the unchanged `PERMISSIONS` table. No inline `"*"` logic was added.
- Tokens and session (FS02): not touched. No Web Storage, URL, log, or query key holds a token. `grep` on the added lines of `apps/web/src/features` for `localStorage`, `sessionStorage`, `window.location`, `navigate(`, `import.meta.env`, `eval(`, `new Function`, `console.`, and `fetch(` returned no hit.
- Transport (FS07, FS08, FD03): every call stays in `ticket.service.ts` through `apiFetch`. No new `fetch`. No refresh logic changed.
- Env and bundle (FS05): no `VITE_*` value added.
- Rendering (FS03): the new texts are string literals or values from `formatWaitMoment` and `ParseDate`, rendered as React text. No `dangerouslySetInnerHTML`, no HTML string, no print path, no `href` from user data. The history shows a moment only after `Date.parse` accepts the string; another value renders "–".
- Redirects (FS04): none.
- Errors (FS06): a 422 detail reaches a field through `handleApiFormError` as text, with the paths `target_at`, `planned_start_at`, and `start_mode` mapped to fields. An unknown error shows "Perubahan tidak dapat disimpan. Coba lagi." No stack is rendered.
- Client trust and integrity (FS09, FS10, FF05): the request holds the mode `now` or `scheduled` and, for `scheduled`, a time that the admin typed. "Mulai sekarang" sends no client clock; the server stores its own time. The dialog sends no start key when the start is read-only (`changedStart` with `locked`), and no finish key when the finish is locked, so a value that the person may not change is not in the body. No owner, status, or total is sent as authority. The three mutation schemas hold no `idempotency_key`; double submit is stopped by the `submitting` ref, the disabled submit button, and the server version check (BR32, AC92). The payload is built from the form values and fixed strings, never from `new Date()` per render (L035); `Date.now()` is used only to check a typed start, not to build the body.
- URLs (FS11): `start_at` in the proposal query is a timestamp of the ticket schedule. No name, email, or phone is in a URL or a query key.
- Uploads and downloads: not touched.
- Dependencies: none changed; `bun audit` is not needed.
- Cross-feature import: `use.ticket.ts` imports `IT_CALENDAR_KEY` from `features/it-calendar/it-calendar.queries` (a queries file, not a service; FA03 and FS1 allow it). `check:arch` passed. The call only invalidates the calendar cache; it exposes no data.

### Coverage (owasp.md)

- Idempotency: not found: checked the three mutation schemas (`RequestTicketAssignSchema`, `RequestTicketReassignSchema`, `RequestTicketChangePrioritySchema`) and none has `idempotency_key`; the guard is the version check. One `submitting` ref and a disabled button stop a double click in the browser.
- Race conditions: found: a late or reordered proposal answer. A sequence counter and an echo check of `start_at` make only the latest answer apply, and a manual finish is never replaced (`assignment-dialog.test.tsx`, "answers in reverse order", "a late proposal does not replace…"). Concurrent admin edits: server version check, verify after merge (F2, F3).
- N+1: found none: one proposal call per change, no call per row or in a loop (FD06); the service test asserts the exact call list (FQ07).
- A01 Access control / API1 / API5 / API7: the UI layers are unchanged and are not the boundary; the route keys are in F2 (verify after merge). The Requester reads both targets inside the reader scope (permission matrix of ui.md).
- A02 Misconfiguration / API8: n/a: no env, header, or CORS change.
- A03 Supply chain: n/a: no dependency change.
- A04 Cryptography: n/a: no token or secret handling touched.
- A05 Injection: found none: all values render as React text; the proposal query goes through `searchParams` of `apiFetch`.
- A06 Insecure design / API6: the start and finish order is checked in the browser for feedback and again by the server (4b-4 and the database CHECK); F3 covers a stale prop.
- A07 Authentication / API2: n/a: not touched.
- A08 Data integrity: the web sends no computed authority. The finish proposal is a server answer that the admin may edit. The echo check drops an answer for another start.
- A09 Logging and alerting: n/a: no `console.*` added; the server writes the activity log (not this track).
- A10 Exceptional conditions: a failed proposal shows "Usulan tidak dapat dimuat. Isi target sendiri." and keeps the finish editable (AC89). A 404 closes the dialog and reloads; a 409 closes it and reloads the ticket.
- API3 Object properties: the request schemas are strict objects of `@ticketing/shared`; the web adds no key outside them.
- API4 Resource consumption: F1 (one read per complete start edit; server rate limiter).
- API9 Inventory: n/a: no endpoint added.
- API10 Third-party APIs: n/a.

## Scan

`bun run check:security -- --base a8e4f077fa088cfa50b22d4ce626d9034c146ada --head HEAD` (merge base of `dev`, run on `c4e36e4`, the commit that added this file; L158):

```
security-quality: PASS (46 changed files, 1 security scope(s))
```
