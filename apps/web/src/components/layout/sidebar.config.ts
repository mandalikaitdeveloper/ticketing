import {
  Home,
  History,
  Layers,
  Package,
  PlugZap,
  Store,
  Warehouse,
  type LucideIcon,
} from "lucide-react";
import { PERMISSIONS, type PermissionKey } from "@/shared/permissions";

export type SidebarItemConfig = {
  title?: string;
  /** Search aliases inherited by descendant destinations. */
  keywords?: readonly string[];
  /** Section divider label rendered as an uppercase heading, not a link. */
  label?: string;
  url?: string;
  icon?: LucideIcon;
  /** Extra path prefixes that also mark this item active (e.g. sibling tabs). */
  match?: string[];
  /**
   * Required when `url` redirects to another path (L060): the item is also active on
   * `path` when `search` accepts the URL search. `sidebar.redirect-active.test.ts` checks it.
   */
  activeOn?: { path: string; search: (search: unknown) => boolean };
  /**
   * Permission gate. The item is hidden unless the user holds this permission
   * (single key) or at least one of them (array). Omit to always show. Applied
   * by `filterSidebarItems`; existing items are ungated until perms are wired in.
   */
  perm?: PermissionKey | PermissionKey[];
  /** Every listed permission is required in addition to the existing any-of `perm` gate. */
  allOf?: readonly PermissionKey[];
  items?: SidebarItemConfig[];
};

export type SidebarGroupConfig = {
  label?: string;
  keywords?: readonly string[];
  items: SidebarItemConfig[];
};

/**
 * Static navigation tree. The foundation keeps the dashboard, the integration client
 * admin, and the activity log (AC7). The group "Data master" holds Daftar Produk, Gudang,
 * then Outlet (BR15), then FG Grouping. Own-account pages (Profil) live in the
 * profile menu (`account-menu-items.tsx`), not in a sidebar group (DS-L06).
 */
export const SIDEBAR_GROUPS: SidebarGroupConfig[] = [
  {
    items: [{ title: "Dashboard", url: "/", icon: Home }],
  },
  {
    label: "Data master",
    items: [
      {
        title: "Daftar Produk",
        url: "/finished-goods",
        icon: Package,
        perm: PERMISSIONS.ticketing.finishedGoodsRead,
      },
      {
        title: "Gudang",
        url: "/warehouse",
        icon: Warehouse,
        perm: PERMISSIONS.ticketing.warehouseRead,
      },
      {
        title: "Outlet",
        url: "/outlet",
        icon: Store,
        perm: PERMISSIONS.ticketing.outletRead,
      },
      {
        title: "FG Grouping",
        url: "/fg-grouping",
        icon: Layers,
        perm: PERMISSIONS.ticketing.fgGroupingRead,
      },
    ],
  },
  {
    label: "Administrasi",
    items: [
      {
        title: "Integrasi API",
        url: "/integration-client",
        icon: PlugZap,
        perm: PERMISSIONS.ticketing.integrationRead,
      },
      {
        title: "Log Aktivitas",
        url: "/activity-log",
        icon: History,
        perm: PERMISSIONS.ticketing.activityLogRead,
      },
    ],
  },
];

export function isPathActive(pathname: string, target: string) {
  if (target === "/") return pathname === "/";
  if (pathname === target) return true;
  if (pathname.startsWith(target + "?")) return true;
  return pathname.startsWith(target + "/");
}

/** True when the location is the redirect target that `activeOn` names. */
export function isActiveOnTarget(item: SidebarItemConfig, pathname: string, search: unknown): boolean {
  return item.activeOn !== undefined && pathname === item.activeOn.path && item.activeOn.search(search);
}

/** Active state of a leaf link: its path (plus `match`), or its `activeOn` target. */
export function isSidebarLeafActive(item: SidebarItemConfig, pathname: string, search: unknown): boolean {
  if (!item.url) return false;
  if (isActiveOnTarget(item, pathname, search)) return true;
  return (
    isPathActive(pathname, item.url) ||
    (item.match?.some((m) => isPathActive(pathname, m)) ?? false)
  );
}

/** Predicate supplied by the caller (wraps `usePermissions().hasAny`). */
export type PermPredicate = (perm: PermissionKey | PermissionKey[]) => boolean;

function isItemAllowed(item: SidebarItemConfig, can: PermPredicate): boolean {
  return (
    (item.perm === undefined || can(item.perm)) &&
    (item.allOf === undefined || item.allOf.every((key) => can(key)))
  );
}

/** Drop divider labels that no longer precede any visible link in their section. */
function pruneOrphanLabels(items: SidebarItemConfig[]): SidebarItemConfig[] {
  return items.filter((item, i) => {
    if (!item.label) return true;
    for (let j = i + 1; j < items.length; j++) {
      if (items[j].label) break;
      return true; // a real item follows before the next label
    }
    return false;
  });
}

/**
 * Recursively filter the nav tree by permission. Leaves the user lacks are
 * removed; branches whose children are all removed collapse; orphaned section
 * labels are pruned. Items without a `perm` always pass, so an unannotated tree
 * is returned unchanged.
 */
export function filterSidebarItems(
  items: SidebarItemConfig[],
  can: PermPredicate,
): SidebarItemConfig[] {
  const kept: SidebarItemConfig[] = [];

  for (const item of items) {
    if (item.label) {
      kept.push(item);
      continue;
    }
    if (!isItemAllowed(item, can)) continue;

    if (item.items?.length) {
      const children = filterSidebarItems(item.items, can);
      if (children.some((c) => c.url || c.items?.length)) {
        kept.push({ ...item, items: children });
      }
      continue;
    }
    kept.push(item);
  }

  return pruneOrphanLabels(kept);
}

/** Apply `filterSidebarItems` across every group, dropping any that empty out. */
export function filterSidebarGroups(
  groups: SidebarGroupConfig[],
  can: PermPredicate,
): SidebarGroupConfig[] {
  return groups
    .map((group) => ({
      ...group,
      items: filterSidebarItems(group.items, can),
    }))
    .filter((group) => group.items.some((i) => i.url || i.items?.length));
}
