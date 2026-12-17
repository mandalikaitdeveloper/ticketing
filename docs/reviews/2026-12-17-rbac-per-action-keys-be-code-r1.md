# CODE review — rbac-per-action-keys be track r1

Date: 2026-12-17 · Reviewer: codex:gpt-6-luna (effort medium, read-only) · Author: claude:claude-sonnet-5-5 (Orca 14eb84f8) · Peer: FE position with the agent reviewer (team mode)
Commit reviewed: 7f2ee0f · Scope: `git diff 26e3eb5..7f2ee0f`, 108 files in five slices of at most 28 files (L002), run in a detached worktree so the mutation checks did not change the files under review

Result: slices 1 to 4 APPROVED; slice 5 REVISE with F1 medium (accepted, fixed in fd90aa5).

## Slice 1

Files:

- `apps/api/src/lib/person-directory.ts`
- `apps/api/src/lib/persons-holding.ts`
- `apps/api/src/lib/validator.ts`
- `apps/api/src/middleware/permission.ts`
- `apps/api/src/modules/application/category/category.route.ts`
- `apps/api/src/modules/application/department/department.route.ts`
- `apps/api/src/modules/application/department/person/person.route.ts`
- `apps/api/src/modules/application/department/person/person.service.ts`
- `apps/api/src/modules/application/holiday/holiday.route.ts`
- `apps/api/src/modules/application/it-calendar/it-calendar.controller.ts`
- `apps/api/src/modules/application/it-calendar/it-calendar.route.ts`
- `apps/api/src/modules/application/it-calendar/it-calendar.service.ts`
- `apps/api/src/modules/application/me/me.service.ts`
- `apps/api/src/modules/auth/auth.service.ts`

Reply:

Verdict: APPROVED

[Certain] Saya tidak menemukan temuan pada slice ini. Guard memakai `effectiveKeys`, rute memakai key yang sesuai, dan penyimpanan key person menangani key tidak dikenal serta login lama.

| id | severity | file:line | finding | fix |
|---|---|---|---|---|
| — | — | — | Tidak ada temuan. | — |

Cakupan: 14 berkas yang disebutkan; route key, `requirePerm`, aturan `is_system`, snapshot key person, scope kalender, N+1, transaksi, race condition, dan referensi role lama di `apps/api/src`.

Batasan: Saya tidak menjalankan tes atau gate, sesuai instruksi review.

## Slice 2

Files:

- `apps/api/src/modules/application/ticket/dashboard/dashboard.route.ts`
- `apps/api/src/modules/application/ticket/dashboard/dashboard.service.ts`
- `apps/api/src/modules/application/ticket/internal/reply-record.shared.ts`
- `apps/api/src/modules/application/ticket/internal/session.shared.ts`
- `apps/api/src/modules/application/ticket/notification/jobs/target-missed.service.ts`
- `apps/api/src/modules/application/ticket/notification/notification.route.ts`
- `apps/api/src/modules/application/ticket/notification/notification.service.ts`
- `apps/api/src/modules/application/ticket/reply/reply.controller.ts`
- `apps/api/src/modules/application/ticket/reply/reply.route.ts`
- `apps/api/src/modules/application/ticket/reply/reply.service.ts`
- `apps/api/src/modules/application/ticket/summary/summary.route.ts`
- `apps/api/src/modules/application/ticket/summary/summary.service.ts`
- `apps/api/src/modules/application/ticket/target-default/target-default.route.ts`
- `apps/api/src/modules/application/ticket/ticket.controller.ts`
- `apps/api/src/modules/application/ticket/ticket.route.ts`
- `apps/api/src/modules/application/ticket/ticket.service.ts`
- `apps/api/src/modules/application/ticket/ticket.utils.ts`
- `apps/api/src/modules/application/ticket/work/jobs/ticket-waiting.service.ts`
- `apps/api/src/modules/application/ticket/work/work.route.ts`
- `apps/api/src/modules/application/ticket/work/work.service.ts`

Reply:

Verdict: **APPROVED**

| ID | Severity | File:line | Finding | Fix |
|---|---|---|---|---|
| — | — | — | Tidak ada temuan pada slice ini. | — |

**Cakupan:** Saya memeriksa perubahan pada seluruh 20 file yang ditetapkan, mencocokkan guard dan cakupan dengan `api.md`, `flow.md`, aturan RBAC dan scope, serta memeriksa penggunaan `is_system`, transaksi, race condition, N+1, aturan layer, dan sisa kode role. Saya juga meninjau tes route terkait untuk cakupan key dan scope.

**Batasan:** Saya tidak menjalankan tes atau gate, sesuai instruksi review read-only. Tinjauan ini hanya mencakup slice yang ditetapkan pada commit `7f2ee0f`.

## Slice 3

Files:

- `apps/api/src/test/ticket/automation/schedule.service.test.ts`
- `apps/api/src/test/ticket/clock-default.offset.test.ts`
- `apps/api/src/test/ticket/dashboard/dashboard.late.service.test.ts`
- `apps/api/src/test/ticket/dashboard/dashboard.route.test.ts`
- `apps/api/src/test/ticket/notification/automation-events.service.test.ts`
- `apps/api/src/test/ticket/notification/notification.assignment.service.test.ts`
- `apps/api/src/test/ticket/notification/notification.fixture.ts`
- `apps/api/src/test/ticket/notification/notification.request.service.test.ts`
- `apps/api/src/test/ticket/notification/notification.work.service.test.ts`
- `apps/api/src/test/ticket/notification/notification.writer.service.test.ts`
- `apps/api/src/test/ticket/reply/attachment.link.service.test.ts`
- `apps/api/src/test/ticket/reply/reply.delete.route.test.ts`
- `apps/api/src/test/ticket/reply/reply.delete.service.test.ts`
- `apps/api/src/test/ticket/reply/reply.post.service.test.ts`
- `apps/api/src/test/ticket/reply/reply.read.service.test.ts`
- `apps/api/src/test/ticket/reply/reply.route.fixture.ts`
- `apps/api/src/test/ticket/reply/reply.route.test.ts`
- `apps/api/src/test/ticket/route-keys.route.test.ts`
- `apps/api/src/test/ticket/summary/summary.counters.service.test.ts`
- `apps/api/src/test/ticket/summary/summary.fixture.ts`
- `apps/api/src/test/ticket/summary/summary.route.test.ts`
- `apps/api/src/test/ticket/target-default/target-default.route.test.ts`
- `apps/api/src/test/ticket/ticket-route-keys.table.ts`

Reply:

Verdict: APPROVED

Findings: None.

Saya tidak menemukan temuan pada file dalam slice ini. [Certain] Tes route memeriksa 401 tanpa token, 403 tanpa key, dan akses melewati guard untuk setiap key yang tercantum; tes modul terkait memeriksa cakupan akses dan respons 404.

| File yang ditinjau | Hasil |
|---|---|
| 23 file tes pada slice yang ditentukan | Tidak ada temuan |

Cakupan: perubahan pada file slice dibanding base `26e3eb5`, pemetaan key dan cakupan di `ticket-route-keys.table.ts`, serta konteks BR/AC dan tabel route di dokumen RBAC. Tidak ditemukan sisa pemeriksaan role lama pada file slice.

Batasan: Saya tidak menjalankan tes atau gate sesuai instruksi review. Tabel route menjadi acuan untuk tes guard; kecocokan tabel dengan registrasi route diperiksa oleh tes arsitektur di luar slice ini.

## Slice 4

Files:

- `apps/api/src/test/ticket/ticket.assign.service.test.ts`
- `apps/api/src/test/ticket/ticket.assigned.reply.service.test.ts`
- `apps/api/src/test/ticket/ticket.change.service.test.ts`
- `apps/api/src/test/ticket/ticket.create.files.service.test.ts`
- `apps/api/src/test/ticket/ticket.create.service.test.ts`
- `apps/api/src/test/ticket/ticket.edit-locked.service.test.ts`
- `apps/api/src/test/ticket/ticket.fixture.ts`
- `apps/api/src/test/ticket/ticket.queue.service.test.ts`
- `apps/api/src/test/ticket/ticket.read.service.test.ts`
- `apps/api/src/test/ticket/ticket.reassign.service.test.ts`
- `apps/api/src/test/ticket/ticket.reclassify.service.test.ts`
- `apps/api/src/test/ticket/ticket.reject.service.test.ts`
- `apps/api/src/test/ticket/ticket.reprioritize.service.test.ts`
- `apps/api/src/test/ticket/ticket.route.test.ts`
- `apps/api/src/test/ticket/ticket.utils.test.ts`
- `apps/api/src/test/ticket/work/ticket-waiting.job.test.ts`
- `apps/api/src/test/ticket/work/work.close-no-response.service.test.ts`
- `apps/api/src/test/ticket/work/work.close.service.test.ts`
- `apps/api/src/test/ticket/work/work.list.service.test.ts`
- `apps/api/src/test/ticket/work/work.route.test.ts`
- `apps/api/src/test/ticket/work/work.solution.service.test.ts`
- `apps/api/src/test/ticket/work/work.start.service.test.ts`
- `apps/api/src/test/ticket/work/work.text.service.test.ts`

Reply:

Verdict: APPROVED

| ID | Severity | File:line | Finding | Fix |
|---|---|---|---|---|
| — | — | — | Tidak ada temuan pada file dalam slice. | — |

**[Certain]** Saya meninjau perubahan test dan fixture pada commit `7f2ee0f` terhadap base `26e3eb5`, serta mencocokkan assertion yang berubah dengan aturan RBAC yang disebutkan. Sesuai instruksi, saya tidak menjalankan test atau gate.

## Slice 5

Files:

- `apps/api/src/test/arch/rbac-keys.arch.test.ts`
- `apps/api/src/test/arch/route-keys.scan.ts`
- `apps/api/src/test/auth/sso/sso.callback.test.ts`
- `apps/api/src/test/auth/start-session.test.ts`
- `apps/api/src/test/category/category.route.test.ts`
- `apps/api/src/test/category/category.service.test.ts`
- `apps/api/src/test/department/department.route.test.ts`
- `apps/api/src/test/department/person/person.route.test.ts`
- `apps/api/src/test/department/person/person.service.test.ts`
- `apps/api/src/test/holiday/holiday.route.test.ts`
- `apps/api/src/test/it-calendar/it-calendar.route.test.ts`
- `apps/api/src/test/it-calendar/it-calendar.service.test.ts`
- `apps/api/src/test/lib/person-directory.test.ts`
- `apps/api/src/test/lib/persons-holding.test.ts`
- `apps/api/src/test/me/me.route.test.ts`
- `apps/api/src/test/middleware/permission.test.ts`
- `apps/api/src/test/migration/directory-tables.migration.test.ts`
- `apps/api/src/test/migration/notification-drop-priority.migration.test.ts`
- `apps/api/src/test/migration/rbac-person-permissions.migration.test.ts`
- `apps/api/src/test/migration/ticket-assignment.migration.test.ts`
- `apps/api/src/test/migration/ticket-attachment-uploader.migration.test.ts`
- `apps/api/src/test/migration/ticket-notification.migration.test.ts`
- `apps/api/src/test/migration/ticket-reply.migration.test.ts`
- `apps/api/src/test/migration/ticket-tables.migration.test.ts`
- `apps/api/src/test/migration/ticket-waiting-automation.migration.test.ts`
- `apps/api/src/test/migration/ticket-work-close.migration.test.ts`
- `apps/api/src/test/setup.reset.test.ts`
- `docs/reviews/2026-12-17-rbac-per-action-keys-be-security.md`

Reply:

Verdict: REVISE

**[Certain]** Pemindaian arsitektur tidak memastikan semua route aplikasi masuk ke tabel kunci. Route baru pada file yang tidak ada di `ROUTE_KEY_TABLE` hanya perlu memiliki guard agar tes lolos.

| ID | Severity | File:line | Finding | Fix |
|---|---|---|---|---|
| F1 | medium | `apps/api/src/test/arch/rbac-keys.arch.test.ts:54` | Tes ini memeriksa guard pada route aplikasi di luar tabel, tetapi tidak mewajibkan route tersebut tercantum di tabel. Menambahkan route baru di file yang belum tercatat dapat lolos selama route itu memiliki guard. Akibatnya, pemeriksaan inventaris BR18/AC23 tidak mencakup seluruh route. | Bandingkan seluruh registrasi route aplikasi yang memerlukan guard dengan tabel, termasuk route dari file yang belum tercantum. Pertahankan pengecualian `me/` sesuai S01. |

**Cakupan:** Membaca protokol review, skill backend-code-review, katalog aturan, plan, dokumen desain RBAC yang disebut, dan diff file slice. Meninjau pemindaian route dan tes terkait. Tidak menjalankan tes atau gate sesuai instruksi reviewer.

