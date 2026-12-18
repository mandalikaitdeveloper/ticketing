# DESIGN review r3 — ticket-target-start

- Reviewed commit: `14280f64553fce5690418702caa626ca4abfa7b3` (delta from `cc41a1f`)
- Reviewer: Codex CLI 0.179.0, `gpt-6.2-astra`, effort `medium`, `codex exec -s read-only`

## Reply

Verdict: APPROVED  
Summary: [Certain] F7 dan F9 sudah ditangani. Saya tidak menemukan cacat baru dalam delta ronde 3.

Findings: []

Coverage: [Certain] Saya memeriksa seluruh delta `cc41a1f..14280f64553fce5690418702caa626ca4abfa7b3`. Untuk F7, `assignment/api.md:167` menjelaskan bahwa tab lama tetap dapat membaca respons baru. Permintaan penugasan tanpa `start_mode` mendapat 422. API dan ADR 0024 sama-sama mewajibkan pengguna memuat ulang tab sebelum penugasan berikutnya. Untuk F9, `0024-ticket-planned-start.md:35` membedakan penghilangan kedua field saat edit dari pengiriman `planned_start_at: null`. Penghilangan mempertahankan nilai tersimpan. API selalu menolak `null` eksplisit.

Limitations: Empat berkas target lainnya tidak berubah dalam delta. Sesuai lingkup DESIGN, saya tidak menjalankan tes, gate, atau deploy. Pemeriksaan posisi sesi tidak dapat menjangkau `origin/dev`.