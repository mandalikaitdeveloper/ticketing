# ERP change for the Ticketing permission keys

Status: ready to send to the ERP admin (code merged on `feature/rbac-per-action-keys`; the generated manifest equals the registry; release after QA). Source: decision 6 of `docs/prd/frm-it-03-rev01.md` §2; [ADR 0023](../architecture/0023-per-action-permission-keys.md); [module docs](../modules/rbac/README.md).
Audience: the ERP integration admin and the ERP admin who edits Jabatan.
ERP code change: none. ERP takes the keys from a manifest file (ERP ADR 0006; ERP `docs/integration/sso.md` → Permission catalog).

## Follow-up 2026-12-21: integration keys removed

Plan `docs/plans/2026-12-21-remove-integration-api.md` removes the integration API of Ticketing. The registry loses
`ticketing:integration:read` and `ticketing:integration:manage`. The manifest now has 30 keys (2 foundation keys, 28 keys of this change).

1. Before the Ticketing deploy, the ERP integration admin uploads the regenerated `docs/integration/ticketing-permissions.json`.
2. The preview must show 2 retired keys (`integration:read`, `integration:manage`) and no added key.
3. The admin applies the file. A Jabatan that holds a retired key keeps it as "Tidak dipakai lagi" until the admin removes it.
4. Until the upload, Ticketing ignores both keys at login: `isValidPermissionKey` drops a key outside the registry (`apps/api/src/modules/auth/sso/sso.service.ts`).

## What changes

| Item | Today | After |
|---|---|---|
| Keys of client `ticketing` | 7 (4 foundation keys, 3 role keys) | 32 (4 foundation keys, 28 new keys) |
| Role keys `ticketing:role:requester`, `:it-staff`, `:it-admin` | active | left out of the file; ERP retires each one that a Jabatan holds |
| Jabatan | One or more Jabatan hold a role key | Three presets (below) hold the new keys |
| Manifest file | `docs/integration/ticketing-permissions.json` (7 keys) | The same path, regenerated from the registry (done in the code wave) |

The new file is generated, not written by hand. The code wave merged it. The 32 keys are in "Manifest content".

## Order of work (the release order; module README BR15)

Do the steps in this order. Ticketing must not deploy before step 5.

1. The developer gives the generated manifest file to the ERP integration admin. A reviewer compares it with the table "Manifest content".
2. The ERP integration admin opens the SSO part of the client `ticketing`, uploads the file, and reads the preview.
   The preview must show 28 added keys and 3 retired keys (or "Tidak dipakai lagi" for each role key a Jabatan holds). It must show no removed foundation key.
3. The admin applies the file. ERP writes one activity log row with the counts of added and retired keys (ERP BR28).
4. The ERP admin builds or edits the Jabatan in the Hak Akses editor, one group "Ticketing": give each Jabatan the keys of its preset (below). A new key belongs to no Jabatan until the admin gives it (`sso.md:97`).
5. Smoke check, part 1 (below). Then the developer deploys the Ticketing code and the migration. Then smoke check, part 2.
6. Each person logs in again. ERP ends the sessions of a Jabatan when its keys change (ERP BR21), so the next login brings the new keys.
7. After part 2 passes, the ERP admin writes down which Jabatan holds which role key (this list is the rollback input). Then the admin removes the three retired role keys from those Jabatan. ERP removes a retired key from the store when no Jabatan holds it.

If Ticketing deploys first, every person gets 403 on every ticket route until step 4 is done.

Warning: from step 3 until the deploy, the old Ticketing release gets no role key. A retired key leaves `app_permissions` (`sso.md:97-99`), so every person is a "person without a role" on the old release.
User decision Q4 accepts this because Ticketing has no production use. Keep this window short. If Ticketing has real users, stop and use a transition manifest (ADR 0023, Revisit when).

## Manifest content

Group names are at most 50 characters and descriptions at most 100. `Level` is the ERP level. `Needs` is `depends_on`. Prefix `ticketing:` is left out of the key column.

| Key | Group | Level | Needs | Description |
|---|---|---|---|---|
| `ticket:create` | Tiket: Pemohon | manage | `ticket:read-own` | Buat tiket |
| `ticket:read-own` | Tiket: Pemohon | view | - | Lihat tiket sendiri |
| `ticket:update-own` | Tiket: Pemohon | manage | `ticket:read-own` | Ubah tiket sendiri yang masih Baru |
| `ticket:cancel-own` | Tiket: Pemohon | manage | `ticket:read-own` | Batalkan tiket sendiri sebelum dikerjakan |
| `ticket:reopen-own` | Tiket: Pemohon | manage | `ticket:read-own` | Buka kembali tiket sendiri yang selesai |
| `ticket:reply-own` | Tiket: Pemohon | manage | `ticket:read-own` | Balas dan hapus balasan di tiket sendiri |
| `ticket:read-assigned` | Tiket: Staf IT | view | - | Lihat tiket yang ditugaskan ke diri sendiri |
| `ticket:reply-assigned` | Tiket: Staf IT | manage | `ticket:read-assigned` | Balas tiket yang ditugaskan ke diri sendiri |
| `ticket:work` | Tiket: Staf IT | manage | `ticket:read-assigned` | Mulai, minta info, dan selesaikan tiket tugasnya |
| `ticket:close-assigned` | Tiket: Staf IT | manage | `ticket:read-assigned` | Tutup tiket yang ditugaskan ke diri sendiri |
| `ticket:read-all` | Tiket: Admin IT | view | - | Lihat semua tiket |
| `ticket:reply-all` | Tiket: Admin IT | manage | `ticket:read-all` | Balas semua tiket |
| `ticket:close-all` | Tiket: Admin IT | full | `ticket:read-all` | Tutup semua tiket |
| `ticket:assign` | Tiket: Admin IT | full | `ticket:read-all` | Tugaskan, alihkan, atur prioritas dan target |
| `ticket:reject` | Tiket: Admin IT | full | `ticket:read-all` | Tolak tiket baru |
| `ticket:reclassify` | Tiket: Admin IT | full | `ticket:read-all` | Ubah jenis dan kategori tiket |
| `calendar:read` | Umum | view | - | Lihat Kalender IT |
| `notification:read` | Umum | view | - | Lihat dan tandai notifikasi sendiri |
| `category:read` | Umum | view | - | Lihat kategori aktif untuk formulir |
| `category:manage` | Pengaturan | full | `category:read` | Kelola kategori |
| `dashboard:read` | Pengaturan | view | - | Lihat Dasbor IT |
| `holiday:read` | Pengaturan | view | - | Lihat hari libur |
| `holiday:manage` | Pengaturan | full | `holiday:read` | Kelola hari libur |
| `target-default:read` | Pengaturan | view | - | Lihat target waktu bawaan |
| `target-default:manage` | Pengaturan | full | `target-default:read` | Ubah target waktu bawaan |
| `department:read` | Pengaturan | view | - | Lihat departemen |
| `department:manage` | Pengaturan | full | `department:read` | Ubah nama tampilan departemen |
| `person:read` | Pengaturan | view | - | Lihat daftar orang dan Staf IT |
| `activity-log:read`, `activity-log:clean` | Log Aktivitas | as today | as today | Unchanged (`integration:read` and `integration:manage` were removed on 2026-12-21, see the follow-up above) |

The ERP limits hold: 32 active keys at this release, 30 after the 2026-12-21 follow-up (limit 200); 3 retired keys at most (limit 1000 stored rows). `depends_on` has no cycle and each list is at most 20 keys.

## Jabatan presets (equal to FRM-IT-03 §IV)

The ERP admin creates one Jabatan per preset, or edits an existing Jabatan. Give exactly these Ticketing keys. The foundation keys (`activity-log:*`; `integration:*` until the 2026-12-21 follow-up) stay with the ERP admin Jabatan as today.

| Preset | Keys |
|---|---|
| Pemohon | `ticket:create`, `ticket:read-own`, `ticket:update-own`, `ticket:cancel-own`, `ticket:reopen-own`, `ticket:reply-own`, `calendar:read`, `notification:read`, `category:read` |
| Staf IT | `ticket:read-assigned`, `ticket:reply-assigned`, `ticket:work`, `ticket:close-assigned`, `calendar:read`, `notification:read`, `category:read` |
| Admin IT | `ticket:read-all`, `ticket:reply-all`, `ticket:close-all`, `ticket:assign`, `ticket:reject`, `ticket:reclassify`, `calendar:read`, `notification:read`, `category:read`, `category:manage`, `dashboard:read`, `holiday:read`, `holiday:manage`, `target-default:read`, `target-default:manage`, `department:read`, `department:manage`, `person:read` |

Rules for the ERP admin:

1. Do not give a Pemohon key to a Jabatan of the IT team. FRM-IT-03 §IV says the IT team does not create tickets. Ticketing does not refuse this combination (ADR 0023 decision 5).
2. The Admin IT preset has no `ticket:work`. A person has one Jabatan. For a person who both assigns and works tickets, create a fourth Jabatan: the Admin IT preset plus `ticket:work` and `ticket:read-assigned`. Do not edit the preset Jabatan.
3. The ERP editor adds the `depends_on` keys when it grants a key (ERP BR29). Check the result against the table. A key without its read key works on its own scope (module README AB1).
4. A change of a Jabatan ends the sessions of its people. Tell them to log in again.

The rule "preset equals §IV" is checked on the Ticketing side by the shared preset test (module README BR6, AC7). That test proves the table above. It does not prove the ERP data.

## Smoke check

Use one test account for each preset. Run the check twice.

1. **Before the deploy (ERP side).** Read the claim `app_permissions` of each test account: on a staging Ticketing deploy, or in the ERP login log. The claim holds only active keys.
2. **After the deploy (Ticketing side).** Log in to Ticketing with each account and read `GET /api/app/me`. The body has no `role` field.

| Account | Expected key list (`app_permissions` and `/me`) |
|---|---|
| Pemohon | equals the Pemohon preset |
| Staf IT | equals the Staf IT preset |
| Admin IT | equals the Admin IT preset |
| ERP admin Jabatan | no `ticketing:role:*` key |

## Rollback

1. Re-upload the old manifest (7 keys). ERP revives a retired role key that a Jabatan still holds (ERP BR26, AB15).
2. If step 7 ran, ERP has removed the role keys that no Jabatan held. Re-uploading the old file makes them active again, but no Jabatan holds them. Give each role key back to the Jabatan on the list of step 7, before the redeploy.
3. Redeploy the previous Ticketing release. The migration drops three columns, so roll back the database from the backup taken before the deploy.
4. Each person logs in again. ERP ends the sessions of a Jabatan when its keys change (ERP BR21).

Do step 7 only after smoke check part 2 passes. Before step 7, rollback needs only items 1, 3, and 4.

## Not in this change

- ERP code, ERP tests, and the ERP Hak Akses editor.
- A preset or a conflict rule in the manifest format. ERP can add them later (ADR 0023 revisit).
- The same `NODE_ENV` fix and the envelope proposal of Rev.01 §5 item 2 (other tracks).
