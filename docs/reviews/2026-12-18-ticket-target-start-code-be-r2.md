# CODE review be r2 — ticket-target-start

- Reviewed commit: `eb53ca9` (delta from `feb5281`)
- Reviewer: Codex CLI 0.179.0, `gpt-6.2-astra`, effort `medium`, `codex exec -s read-only`

## Reply

Verdict: REVISE  
Summary: **[Certain]** F1, F2, dan F4 ronde pertama sudah diperbaiki. Perbaikan F3 membuka dua jalur yang dapat mengirim respons 200 dengan tanggal di luar kontrak JSON.

Findings:

- id: F1  
  severity: medium  
  rule: H01  
  path: apps/api/src/modules/application/ticket/ticket.service.ts:429  
  evidence: Untuk `start_at=9999-12-31T16:00:00Z`, tanggal Jakarta masih 31 Desember, sehingga guard menerima input. Penambahan delapan jam membawa `suggested_at` ke tahun 10000. JSON memakai awalan `+010000`, sedangkan `zDate` hanya menerima tahun empat digit pada string.  
  fix: Kembalikan `suggested_at: null` jika hasil perhitungan melampaui rentang kontrak. Tambahkan tes yang memvalidasi seluruh respons JSON dengan skema bersama.

- id: F2  
  severity: medium  
  rule: H01  
  path: apps/api/src/modules/application/ticket/ticket.service.ts:424  
  evidence: `zDateTime` menerima `9999-12-31T23:59:59-01:00`. Pada tiket `project`, layanan mengembalikan `start_at` yang menjadi `+010000-01-01T00:59:59.000Z` setelah serialisasi. Skema respons menolak string tersebut.  
  fix: Periksa apakah `start_at` dapat diserialisasi sesuai kontrak sebelum mengembalikannya. Untuk kasus ini, kirim 422 pada `start_at` dan tambahkan tes route dengan offset tersebut.

Coverage: Saya memeriksa seluruh delta `feb5281..eb53ca904416ff93bd69b3d4e652d120c237d972` terhadap empat disposisi ARC. N5 kini memakai ekspektasi fixture yang independen dari SQL. Keempat jalur pemetaan F2 memakai jam permintaan. Tes AC80 memeriksa status, field, dan pesan. Untuk F3, saya menelusuri perhitungan tanggal hingga format JSON.

Limitations: Review bersifat statis. Sesuai instruksi, saya tidak menjalankan Git, tes, atau gate.
## Dispositions (ARC)

- F1, F2 (medium) — accepted with one ARC rule: `suggestTarget` refuses an anchor with 422 on `start_at` when anchor + 400 days passes 9999-12-31T23:59:59.999Z, for every type. Fix `32a167c`.
