const CATALOG = {
  ticketing: {
    activityLogRead: { key: "ticketing:activity-log:read", description: "Lihat log aktivitas" },
    activityLogClean: { key: "ticketing:activity-log:clean", description: "Bersihkan log aktivitas lama" },
    integrationRead: { key: "ticketing:integration:read", description: "Lihat client & API key integrasi" },
    integrationManage: { key: "ticketing:integration:manage", description: "Kelola client & API key integrasi" },
    finishedGoodsRead: { key: "ticketing:finished-goods:read", description: "Lihat katalog barang jadi" },
    warehouseRead: { key: "ticketing:warehouse:read", description: "Lihat gudang" },
    outletRead: { key: "ticketing:outlet:read", description: "Lihat outlet" },
    fgGroupingRead: { key: "ticketing:fg-grouping:read", description: "Lihat FG Grouping" },
  },
} as const satisfies Record<string, Record<string, { key: string; description: string; group?: string }>>;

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

export function getAllPermissions(): Array<{ key: string; description: string; module: string; group?: string }> {
  return Object.entries(CATALOG).flatMap(([module, leaves]) =>
    Object.values(leaves).map((v) => ({
      key: v.key,
      description: v.description,
      module,
      ...("group" in v && v.group !== undefined ? { group: v.group as string } : {}),
    })),
  );
}

export function isValidPermissionKey(key: string): key is PermissionKey {
  return getAllPermissions().some((p) => p.key === key);
}

export function getAllPermissionKeys(): PermissionKey[] {
  return getAllPermissions().map((p) => p.key as PermissionKey);
}
