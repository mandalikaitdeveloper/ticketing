# CODE review r1: ticket attachment name test flake (bugfix)

Reviewed commit: f816517 (diff `origin/main..f816517`, 1 test file)
Reviewer: codex CLI, model gpt-6-luna, effort medium, `-s read-only`, new session
Author: claude:claude-sonnet-5-5 (BE executor)
Stage: CODE, bugfix branch `bugfix/ticket-attachment-name-test-flake`
Round: 1 of cap 5
Plan: `docs/plans/2026-12-17-ticket-attachment-name-test-flake.md`
Reply saved: verbatim below (Indonesian).

## Reply

Verdict: APPROVED
Summary: [Certain] Perbaikan menutup sumber flake: nama `a.png` dapat muncul di key berakhiran UUID `.png`. Spy dipulihkan dalam `finally`, dan pemeriksaan tambahan tidak menemukan assertion negatif lain yang rentan terhadap key atau token acak.

Findings:
- Tidak ada.

Coverage: Membaca `AGENTS.md`, plan mini, diff, seluruh `ticket.create.files.service.test.ts`, dan `document-file.ts:80`; mencari pola `.not.toContain`, `.not.toMatch`, dan `.not.toEqual` di `apps/api/src/test`. Memeriksa bahwa `createBody()` membuat `idempotency_key` melalui `crypto.randomUUID()`; nilainya menjadi UUID tetap selama pemanggilan, tetapi insert yang diuji gagal dan tidak menyimpan tiket. Assertion baru memeriksa nama lengkap serta `rahasia`, yang tidak dapat muncul dalam key hex.

Limitations: Tidak menjalankan tes atau gate sesuai instruksi. Tidak memeriksa perilaku runtime di luar bukti kode yang dibaca.

## Dispositions

No finding. Nothing to fix.
