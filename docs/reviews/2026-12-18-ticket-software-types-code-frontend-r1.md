# Review: ticket software types — code-frontend-r1

Reviewer: codex:gpt-6-luna, effort medium, `codex exec -s read-only`. Reviewed commit: e8e64ee.

```text
Verdict: APPROVED
Summary: [Certain] Semua layar yang memfilter atau menampilkan jenis permintaan memakai `TICKET_TYPE_LABELS`. Kelima contoh di form sama persis dengan `ui.md`, dan saya tidak menemukan label lama atau temuan terbuka dalam cakupan ini.

Findings:
- Tidak ada.

Coverage: `/tmp/software-types/slice-c-e8e64ee.diff`; `apps/web/src/features/ticket/ticket.labels.ts`; `apps/web/src/features/ticket/components/ticket-fields.tsx`; `apps/web/src/features/ticket/components/assignment/assignment-dialog.tsx`; `apps/web/src/features/it-calendar/it-calendar.labels.ts`; `apps/web/src/features/it-calendar/components/calendar-filters.tsx`; `apps/web/src/test/ticket/ticket.labels.test.ts`; `ticket-create-page.test.tsx`; `ticket-detail.test.tsx`; `gaps/assignment-gaps.test.tsx`; `change-type-dialog.test.tsx`; `ticket-queue.test.tsx`; `apps/web/src/test/it-calendar/it-calendar.labels.test.ts`; `calendar-filters.test.tsx`; bagian “Software request types and categories” di `docs/modules/ticket/ui.md` dan `docs/modules/ticket/README.md`; hasil pencarian label serta perlakuan khusus `project` di `apps/web/src`.

Limitations: Tidak menjalankan tes atau gate sesuai instruksi.
```

