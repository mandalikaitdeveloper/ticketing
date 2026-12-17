import {
  Home,
  History,
  PlugZap,
  Building2,
  Ticket,
  ClipboardList,
  ListChecks,
  Timer,
  LayoutDashboard,
  CalendarDays,
  Tags,
  type LucideIcon,
} from "lucide-react";
import type { ResponseTicketCountersDTO } from "@ticketing/shared/ticket/summary/summary.schema";
import type { HomeKind } from "@/features/auth/home-page";
import { PERMISSIONS, type PermissionKey } from "@/shared/permissions";

/** Key of a menu counter in the answer of `GET /api/app/tickets/counters`. */
export type SidebarCounterKey = Exclude<keyof ResponseTicketCountersDTO, "generated_at">;

/** Keys that let a person see at least one counter entry. No key, no counter request. */
export const COUNTER_PERMISSIONS: PermissionKey[] = [
  PERMISSIONS.ticketing.ticketReadOwn,
  PERMISSIONS.ticketing.ticketReadAssigned,
  PERMISSIONS.ticketing.ticketReadAll,
];

export type SidebarItemConfig = {
  /** Counter shown as a badge on this entry. A null counter shows nothing (ADR 0022 decision 2). */
  counter?: SidebarCounterKey;
  title?: string;
  /** Search aliases inherited by descendant destinations. */
  keywords?: readonly string[];
  /** Section divider label rendered as an uppercase heading, not a link. */
  label?: string;
  url?: string;
  icon?: LucideIcon;
  /** Extra path prefixes that also mark this item active (e.g. sibling tabs). */
  match?: string[];
  /** Path prefixes owned by another entry. The item is not active there, even below its own `url`. */
  except?: string[];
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
  /**
   * Home gate (D4, rbac BR12). The item shows only to a person whose home page is of this kind
   * (`homeFor`). The kind is the third argument of the filter; without it the item is hidden.
   */
  home?: HomeKind;
  items?: SidebarItemConfig[];
};

export type SidebarGroupConfig = {
  label?: string;
  keywords?: readonly string[];
  items: SidebarItemConfig[];
};

/**
 * Static navigation tree. The foundation keeps the dashboard, the integration client
 * admin, and the activity log (ADR 0011 item 6). Own-account pages (Profil) live in the
 * profile menu (`account-menu-items.tsx`), not in a sidebar group (DS-L06).
 */
export const SIDEBAR_GROUPS: SidebarGroupConfig[] = [
  {
    items: [
      { title: "Dashboard", url: "/", icon: Home, home: "dashboard" },
      {
        title: "Tiket Saya",
        url: "/ticket",
        icon: Ticket,
        perm: PERMISSIONS.ticketing.ticketReadOwn,
        counter: "my_tickets",
        // Sibling destinations under /ticket belong to their own entries; /ticket/<number> and /ticket/new stay here.
        except: ["/ticket/assignment", "/ticket/dashboard", "/ticket/worklist", "/ticket/target-default"],
      },
      { title: "Antrean Saya", url: "/ticket/worklist", icon: ListChecks, perm: PERMISSIONS.ticketing.ticketReadAssigned, counter: "worklist" },
      { title: "Penugasan Tiket", url: "/ticket/assignment", icon: ClipboardList, perm: PERMISSIONS.ticketing.ticketReadAll, counter: "assignment_queue" },
      { title: "Kalender IT", url: "/it-calendar", icon: CalendarDays, perm: PERMISSIONS.ticketing.calendarRead },
      { title: "Dasbor IT", url: "/ticket/dashboard", icon: LayoutDashboard, perm: PERMISSIONS.ticketing.dashboardRead },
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
  {
    label: "Pengaturan",
    items: [
      {
        title: "Departemen",
        url: "/department",
        icon: Building2,
        perm: PERMISSIONS.ticketing.departmentRead,
      },
      { title: "Target Bawaan", url: "/ticket/target-default", icon: Timer, perm: PERMISSIONS.ticketing.targetDefaultRead },
      { title: "Hari Libur", url: "/holiday", icon: CalendarDays, perm: PERMISSIONS.ticketing.holidayRead },
      { title: "Kategori", url: "/category", icon: Tags, perm: PERMISSIONS.ticketing.categoryManage },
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
  if (item.except?.some((path) => isPathActive(pathname, path))) return false;
  return (
    isPathActive(pathname, item.url) ||
    (item.match?.some((m) => isPathActive(pathname, m)) ?? false)
  );
}

/** Predicate supplied by the caller (wraps `usePermissions().hasAny`). */
export type PermPredicate = (perm: PermissionKey | PermissionKey[]) => boolean;

function isItemAllowed(item: SidebarItemConfig, can: PermPredicate, home?: HomeKind): boolean {
  return (
    (item.home === undefined || item.home === home) &&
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
  home?: HomeKind,
): SidebarItemConfig[] {
  const kept: SidebarItemConfig[] = [];

  for (const item of items) {
    if (item.label) {
      kept.push(item);
      continue;
    }
    if (!isItemAllowed(item, can, home)) continue;

    if (item.items?.length) {
      const children = filterSidebarItems(item.items, can, home);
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
  home?: HomeKind,
): SidebarGroupConfig[] {
  return groups
    .map((group) => ({
      ...group,
      items: filterSidebarItems(group.items, can, home),
    }))
    .filter((group) => group.items.some((i) => i.url || i.items?.length));
}
