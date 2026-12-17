# Frontend security evidence — ticket-fe-takeover

Skill: frontend-security-review
Scope: apps/web/src/features/ticket, apps/web/src/features/department, apps/web/src/features/auth, apps/web/src/features/me, apps/web/src/components/layout, apps/web/src/app/(application)
Findings: none
Remediation: not needed
Re-review: Dispatch 1 added tests only, plus one production change: the `TYPE_CATEGORY_LOCKED` refusal in `ticket-edit-dialog.tsx` now renders a fixed Indonesian constant in the `Alert` component (no server text, no HTML). The new tests assert that a title, a description, and a reply body with `<script>` and `<img onerror>` render as literal text, and that the attachment pop-up keeps `opener = null` and a blocked pop-up never requests a link. Checks 1 to 10 below still hold. The backend route keys are checked against `docs/modules/rbac/api.md`; the strict check after the BE merge stays with the orchestrator. Command: `bun run check:security -- --base 35e68c281ca7f7b2acde5202ec9a587d6f1fae02 --head HEAD`, output: `security-quality: PASS (2 security scope(s))`.
Status: PASS

## Checks

1. **Authorization (FS01).** Each guarded route calls `requirePermission` with a `PERMISSIONS.ticketing` key of `docs/modules/rbac/api.md`:
   `/ticket` → `ticketReadOwn`, `/ticket/new` → `ticketCreate`, `/ticket/$number` → any of the three `read-*` keys,
   `/ticket/assignment` → `ticketReadAll`, `/ticket/target-default` → `targetDefaultRead`, `/department` → `departmentRead`.
   Write controls use `<Can>` or `usePermissions().has` with `departmentManage`, `targetDefaultManage`, `ticketAssign`, `ticketReject`, `ticketReclassify`.
   Sidebar entries carry the key of `rbac/ui.md` → Menu. No raw key string and no role read remain (`rg role` finds only ARIA roles, `roleDisplayName` (the ERP Jabatan text), and the reply `sender_role` label from the API).
   `require-role.ts` and the `"*"` bypass are gone. The backend `requirePerm` stays the authority; verify after the BE merge.
2. **Tokens (FS02, FA07).** No change to token handling. `localStorage` holds only the sidebar collapsed flag.
3. **Transport (FS07, FS08).** Every call goes through a `*.service.ts` and `apiFetch`. No new `fetch`.
4. **Env (FS05).** No new `VITE_*` value.
5. **Rendering (FS03).** No `dangerouslySetInnerHTML`. The ticket text renders as React text. `safeAttachmentUrl` checks the protocol. The PDF tab sets `opener = null`; the profile link has `rel="noopener noreferrer"`.
6. **Redirects (FS04).** `requirePermission` redirects to the fixed path `/`. The home resolver navigates only to fixed routes chosen by `homeFor`.
7. **Errors (FS06).** The C9 field text is a fixed Indonesian constant. No stack or body dump.
8. **Client trust (FS09, FS10).** The edit request sends no authority field. A locked ticket sends the stored type and category; the server answers 409 `TYPE_CATEGORY_LOCKED` otherwise. Create and reply derive `idempotency_key` from the payload (`keyFor`). The URL holds filters and paging only.
9. **Uploads.** Unchanged in this branch.
10. **Dependencies.** No package change.
