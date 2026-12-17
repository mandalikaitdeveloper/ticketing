// The Ticketing registry: one key for each action and each data scope (docs/modules/rbac/README.md, ADR 0023).
// `actor: true` marks a key that means "this person acts on its own or assigned tickets". The `is_system`
// bypass never grants an actor key (BR8; `effectiveKeys` in scope.ts).
const CATALOG = {
  ticketing: {
    // Tiket: Pemohon
    ticketCreate: { key: "ticketing:ticket:create", description: "Membuat tiket", group: "Tiket: Pemohon", actor: true },
    ticketReadOwn: { key: "ticketing:ticket:read-own", description: "Melihat tiket milik sendiri", group: "Tiket: Pemohon", actor: true },
    ticketUpdateOwn: { key: "ticketing:ticket:update-own", description: "Mengubah judul, deskripsi, jenis, dan kategori tiket baru milik sendiri", group: "Tiket: Pemohon", actor: true },
    ticketCancelOwn: { key: "ticketing:ticket:cancel-own", description: "Membatalkan tiket baru milik sendiri yang belum ditugaskan", group: "Tiket: Pemohon", actor: true },
    ticketReopenOwn: { key: "ticketing:ticket:reopen-own", description: "Membuka kembali tiket selesai milik sendiri", group: "Tiket: Pemohon", actor: true },
    ticketReplyOwn: { key: "ticketing:ticket:reply-own", description: "Membalas tiket milik sendiri dan menghapus balasan atau lampiran sendiri", group: "Tiket: Pemohon", actor: true },
    // Tiket: Staf IT
    ticketReadAssigned: { key: "ticketing:ticket:read-assigned", description: "Melihat tiket yang ditugaskan kepada sendiri dan antrean kerja", group: "Tiket: Staf IT", actor: true },
    ticketReplyAssigned: { key: "ticketing:ticket:reply-assigned", description: "Membalas tiket yang ditugaskan kepada sendiri", group: "Tiket: Staf IT", actor: true },
    ticketWork: { key: "ticketing:ticket:work", description: "Mulai proses, minta info, dan tandai selesai tiket yang ditugaskan", group: "Tiket: Staf IT", actor: true },
    ticketCloseAssigned: { key: "ticketing:ticket:close-assigned", description: "Menutup tiket yang ditugaskan kepada sendiri", group: "Tiket: Staf IT" },
    // Tiket: Admin IT
    ticketReadAll: { key: "ticketing:ticket:read-all", description: "Melihat semua tiket dan daftar penugasan", group: "Tiket: Admin IT" },
    ticketReplyAll: { key: "ticketing:ticket:reply-all", description: "Membalas tiket mana pun", group: "Tiket: Admin IT", actor: true },
    ticketCloseAll: { key: "ticketing:ticket:close-all", description: "Menutup tiket mana pun", group: "Tiket: Admin IT" },
    ticketAssign: { key: "ticketing:ticket:assign", description: "Menugaskan tiket, mengatur prioritas dan target, dan melihat saran target", group: "Tiket: Admin IT" },
    ticketReject: { key: "ticketing:ticket:reject", description: "Menolak tiket baru", group: "Tiket: Admin IT" },
    ticketReclassify: { key: "ticketing:ticket:reclassify", description: "Mengubah jenis dan kategori tiket", group: "Tiket: Admin IT" },
    dashboardRead: { key: "ticketing:dashboard:read", description: "Melihat kartu dan angka Dasbor IT", group: "Tiket: Admin IT" },
    // Umum
    calendarRead: { key: "ticketing:calendar:read", description: "Melihat kalender kerja IT", group: "Umum" },
    notificationRead: { key: "ticketing:notification:read", description: "Melihat dan membaca notifikasi sendiri", group: "Umum" },
    categoryRead: { key: "ticketing:category:read", description: "Melihat kategori aktif untuk formulir tiket", group: "Umum" },
    // Pengaturan
    categoryManage: { key: "ticketing:category:manage", description: "Mengelola kategori tiket", group: "Pengaturan" },
    holidayRead: { key: "ticketing:holiday:read", description: "Melihat daftar hari libur", group: "Pengaturan" },
    holidayManage: { key: "ticketing:holiday:manage", description: "Menambah, mengubah, dan menghapus hari libur", group: "Pengaturan" },
    targetDefaultRead: { key: "ticketing:target-default:read", description: "Melihat target jam bawaan", group: "Pengaturan" },
    targetDefaultManage: { key: "ticketing:target-default:manage", description: "Mengubah target jam bawaan", group: "Pengaturan" },
    departmentRead: { key: "ticketing:department:read", description: "Melihat daftar departemen", group: "Pengaturan" },
    departmentManage: { key: "ticketing:department:manage", description: "Mengubah nama tampilan departemen", group: "Pengaturan" },
    personRead: { key: "ticketing:person:read", description: "Melihat daftar orang dan staf IT", group: "Pengaturan" },
    // Foundation keys, unchanged
    activityLogRead: { key: "ticketing:activity-log:read", description: "Lihat log aktivitas", group: "Log Aktivitas" },
    activityLogClean: { key: "ticketing:activity-log:clean", description: "Bersihkan log aktivitas lama", group: "Log Aktivitas" },
    integrationRead: { key: "ticketing:integration:read", description: "Lihat client & API key integrasi", group: "Integrasi" },
    integrationManage: { key: "ticketing:integration:manage", description: "Kelola client & API key integrasi", group: "Integrasi" },
  },
  // Every leaf has a group: the ERP permission manifest refuses a key without one (ADR 0011 item 2).
} as const satisfies Record<string, Record<string, { key: string; description: string; group: string; actor?: true }>>;

type Catalog = typeof CATALOG;

type FlattenGroup<G> = { [L in keyof G]: G[L] extends { key: infer K } ? K : never };
type Flatten<C> = { [M in keyof C]: FlattenGroup<C[M]> };

function flattenCatalog<C extends Record<string, Record<string, { key: string; group?: string }>>>(
  catalog: C,
): Flatten<C> {
  return Object.fromEntries(
    Object.entries(catalog).map(([group, leaves]) => [
      group,
      Object.fromEntries(Object.entries(leaves).map(([leaf, v]) => [leaf, (v as { key: string }).key])),
    ]),
  ) as Flatten<C>;
}

export const PERMISSIONS: Flatten<Catalog> = flattenCatalog(CATALOG);

export type PermissionKey = {
  [M in keyof Catalog]: {
    [L in keyof Catalog[M]]: Catalog[M][L] extends { key: infer K } ? K : never;
  }[keyof Catalog[M]];
}[keyof Catalog];

export type PermissionEntry = { key: string; description: string; module: string; group: string; actor: boolean };

export function getAllPermissions(): PermissionEntry[] {
  return Object.entries(CATALOG).flatMap(([module, leaves]) =>
    Object.values(leaves as Record<string, { key: string; description: string; group: string; actor?: true }>).map((v) => ({
      key: v.key,
      description: v.description,
      module,
      group: v.group,
      actor: v.actor === true,
    })),
  );
}

export function isValidPermissionKey(key: string): key is PermissionKey {
  return getAllPermissions().some((p) => p.key === key);
}

export function getAllPermissionKeys(): PermissionKey[] {
  return getAllPermissions().map((p) => p.key as PermissionKey);
}
