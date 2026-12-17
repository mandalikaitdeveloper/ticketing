# Frontend security evidence — ticket work and close, waiting automation (FE: S6 and S10 ticket UI)

Skill: frontend-security-review
Scope: apps/web/src/features/ticket/work, apps/web/src/features/ticket/components, apps/web/src/features/ticket/reply, apps/web/src/app/(application)/ticket/worklist.tsx, apps/web/src/app/(application)/index.tsx, apps/web/src/components/layout/sidebar.config.ts, apps/web/src/features/auth/home-page.ts
Findings: none open. One a11y finding fixed during the build (not a security finding): the dialog textarea and the reply composer used the same DOM id `body`; the dialog passes its own id `work-text-body` to `TextareaForm` and keeps the field name `body`.
Remediation: not needed for security. Checked items:

- FS01 authorization: the route `/ticket/worklist` guards with `requirePermission(ticketReadAssigned)`; the sidebar entry has `perm: ticketReadAssigned`; each work button and menu item reads `usePermissions().has(...)` (ticketWork, ticketCloseAssigned or ticketCloseAll, ticketReopenOwn) together with `allowed_actions`. Keys match the backend `requirePerm` in `work.route.ts` and `reply.route.ts` (worklist: read-assigned; start, request-info, resolve: work; reopen: reopen-own; close and close-without-response: close-assigned or close-all). Keys come from `PERMISSIONS`; no raw string. Home page `/` uses `homeFor` on session keys.
- FS02, FS07: no token, Web Storage, or cookie code added.
- FA02: every call is in `work.service.ts` through `apiFetch`; no new `fetch`.
- FS03: no `dangerouslySetInnerHTML`, no `eval`. Titles, questions, solutions, reasons, and close reasons render as React text with `whitespace-pre-wrap` (BR30, AB15); the tests assert that `<script>`, `<b>`, and `<img>` stay text.
- FS04: no redirect from user input. The home redirect uses fixed paths.
- FS05: no `VITE_*` value added.
- FS06: toasts show fixed Indonesian text or the moment from the `details` of a typed 409; no stack or object dump.
- FS09: requests carry only `version`, the typed text, files, and `idempotency_key`; the shared strict schema refuses `status`, `actor`, or time fields before any request (`work.service.test.ts`). `close_open`, `no_response_close_open`, and the marks come from the server; the web compares no clock (test with a fake browser date).
- FS10: one key per dialog open (`useTicketUploadKey`); a retry of the same text and files reuses it; a changed text makes a new key; success resets it. The body uses user input and fixed values only (L035). A mutation check (random key per submit) made the test fail.
- FS11: the worklist URL holds `tab`, `search`, `status`, `priority`, `page`, `take` only.
- Uploads: the dropzone and local check of S3 are reused; the server limits size and type.
- Double submit: a submit lock ref plus a busy button; a test sends two clicks and sees one request.

Re-review: `bun run --cwd apps/web gate` (68 files, 375 tests pass), `bun run --cwd apps/web test:ui` (54 files, 327 tests pass), `bun run --cwd apps/web build` (exit 0), `bun run check:parity` (0 error, 0 warn). The `check:security` scan output is recorded in the FE report after this commit.
Status: PASS
