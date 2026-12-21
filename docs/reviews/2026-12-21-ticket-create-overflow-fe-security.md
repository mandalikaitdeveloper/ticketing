# Frontend security review: Buat Tiket page overflow

Date: 2026-12-21 · Commits reviewed: `3bb267c6`, `f3a6f102`
Skill: frontend-security-review
Scope: apps/web (`src/features/ticket/components/ticket-create-page.tsx`, `src/test/ticket/ticket-create-page.test.tsx`)
Findings: none
Remediation: none needed
Re-review: `bun run --cwd apps/web gate` exit 0; `bun run --cwd apps/web test:ui` 768 passed
Status: PASS

## Checklist

- **Change.** One Tailwind class (`relative`) on the fields container and one component test. No logic changed.
- **Permission layers.** The route guard, `<Can>`, and the backend `requirePerm` for `ticket:create` are not touched.
- **Tokens, storage, redirects.** Not touched. No new `return_to`, URL, or Web Storage use.
- **XSS.** No new rendering of user input; no `dangerouslySetInnerHTML`.
- **Client trust and integrity.** The idempotency key, the attachment limits (3 files, 5 MB), and the submit flow are unchanged.
- **Env and dependencies.** No `VITE_` variable and no dependency change, so `bun audit` is not needed.
