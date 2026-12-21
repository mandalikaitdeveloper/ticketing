import { describe, expect, it } from "vitest";
import {
    SIDEBAR_GROUPS,
    filterSidebarGroups as filterGroupsByHome,
    filterSidebarItems,
    type SidebarGroupConfig,
    type SidebarItemConfig,
    type PermPredicate,
} from "@/components/layout/sidebar.config";
import type { HomeKind } from "@/features/auth/home-page";
import { PERMISSIONS, getAllPermissionKeys } from "@/shared/permissions";

/**
 * Key gating tests assume the greeting home page, where the entry Dashboard shows (D4).
 * The "home gate" tests below pass the kind of home page on purpose.
 */
function filterSidebarGroups(groups: SidebarGroupConfig[], can: PermPredicate, home: HomeKind | undefined = "dashboard") {
    return filterGroupsByHome(groups, can, home);
}

/** Any-of semantics, like `usePermissions().hasAny`; `isSystem` stands for an `is_system` account that passes every key (BR8) in these fixtures. */
function canFrom(perms: string[], isSystem = false): PermPredicate {
    const set = new Set(perms);
    return (perm) => {
        if (isSystem) return true;
        const keys = Array.isArray(perm) ? perm : [perm];
        return keys.some((k) => set.has(k));
    };
}

function titlesOf(groups: SidebarGroupConfig[]): string[] {
    const titles: string[] = [];
    const walk = (items: SidebarItemConfig[]) => {
        for (const item of items) {
            if (item.title) titles.push(item.title);
            if (item.items) walk(item.items);
        }
    };
    groups.forEach((g) => walk(g.items));
    return titles;
}

function urlsOf(groups: SidebarGroupConfig[]): string[] {
    const urls: string[] = [];
    const walk = (items: SidebarItemConfig[]) => {
        for (const item of items) {
            if (item.url) urls.push(item.url);
            if (item.items) walk(item.items);
        }
    };
    groups.forEach((g) => walk(g.items));
    return urls;
}

function labelsOf(groups: SidebarGroupConfig[]): Array<string | undefined> {
    return groups.map((group) => group.label);
}

const ALL_TITLES = [
    "Dashboard", "Tiket Saya", "Antrean Saya", "Penugasan Tiket", "Kalender IT", "Dasbor IT",
    "Log Aktivitas", "Departemen", "Target Bawaan", "Hari Libur", "Kategori",
];
const ALL_URLS = [
    "/", "/ticket", "/ticket/worklist", "/ticket/assignment", "/it-calendar", "/ticket/dashboard",
    "/activity-log", "/department", "/ticket/target-default", "/holiday", "/category",
];

describe("sidebar tree", () => {
    it("holds the ticket, calendar, administration, and settings destinations in one order", () => {
        expect(titlesOf(SIDEBAR_GROUPS)).toEqual(ALL_TITLES);
    });

    it("has one Pengaturan group: Departemen, Target Bawaan, Hari Libur, Kategori", () => {
        const settings = SIDEBAR_GROUPS.filter((group) => group.label === "Pengaturan");
        expect(settings).toHaveLength(1);
        expect(titlesOf(settings)).toEqual(["Departemen", "Target Bawaan", "Hari Libur", "Kategori"]);
    });

    it("has no Data master group: the catalog screens of the DRP foundation are removed (plan AC6)", () => {
        expect(labelsOf(SIDEBAR_GROUPS)).toEqual([undefined, "Administrasi", "Pengaturan"]);
        expect(SIDEBAR_GROUPS.some((group) => group.label === "Data master")).toBe(false);
    });

    it("shows every destination to a person who holds every key", () => {
        const groups = filterSidebarGroups(SIDEBAR_GROUPS, canFrom(getAllPermissionKeys()));
        expect(titlesOf(groups)).toEqual(ALL_TITLES);
    });

    it("AC40: shows Kalender IT for calendar:read, whatever other key the person holds", () => {
        const requester = [PERMISSIONS.ticketing.calendarRead, PERMISSIONS.ticketing.ticketReadOwn];
        const staff = [PERMISSIONS.ticketing.calendarRead, PERMISSIONS.ticketing.ticketReadAssigned];
        const admin = [PERMISSIONS.ticketing.calendarRead, PERMISSIONS.ticketing.ticketReadAll];
        expect(titlesOf(filterSidebarGroups(SIDEBAR_GROUPS, canFrom(requester)))).toEqual(["Dashboard", "Tiket Saya", "Kalender IT"]);
        expect(titlesOf(filterSidebarGroups(SIDEBAR_GROUPS, canFrom(staff)))).toEqual(["Dashboard", "Antrean Saya", "Kalender IT"]);
        expect(titlesOf(filterSidebarGroups(SIDEBAR_GROUPS, canFrom(admin)))).toEqual(["Dashboard", "Penugasan Tiket", "Kalender IT"]);
    });

    it("AC40: hides Kalender IT for a person without calendar:read", () => {
        const noKey = canFrom([PERMISSIONS.ticketing.ticketReadOwn, PERMISSIONS.ticketing.categoryRead]);
        expect(titlesOf(filterSidebarGroups(SIDEBAR_GROUPS, noKey))).toEqual(["Dashboard", "Tiket Saya"]);
    });

    it("shows Hari Libur for holiday:read and Kategori for category:manage, each alone", () => {
        const holiday = filterSidebarGroups(SIDEBAR_GROUPS, canFrom([PERMISSIONS.ticketing.holidayRead]));
        expect(titlesOf(holiday)).toEqual(["Dashboard", "Hari Libur"]);
        expect(labelsOf(holiday)).toEqual([undefined, "Pengaturan"]);
        const category = filterSidebarGroups(SIDEBAR_GROUPS, canFrom([PERMISSIONS.ticketing.categoryManage]));
        expect(titlesOf(category)).toEqual(["Dashboard", "Kategori"]);
    });

    it("keeps Kategori hidden for category:read alone", () => {
        const can = canFrom([PERMISSIONS.ticketing.categoryRead]);
        expect(titlesOf(filterSidebarGroups(SIDEBAR_GROUPS, can))).toEqual(["Dashboard"]);
    });

    it("shows Antrean Saya for ticket:read-assigned only, and reads the key, not a role (AC70)", () => {
        const can = canFrom([PERMISSIONS.ticketing.ticketReadAssigned]);
        expect(titlesOf(filterSidebarGroups(SIDEBAR_GROUPS, can))).toEqual(["Dashboard", "Antrean Saya"]);
        const withoutKey = canFrom([PERMISSIONS.ticketing.ticketWork, PERMISSIONS.ticketing.ticketReadOwn, PERMISSIONS.ticketing.ticketCloseAssigned]);
        expect(titlesOf(filterSidebarGroups(SIDEBAR_GROUPS, withoutKey))).toEqual(["Dashboard", "Tiket Saya"]);
    });

    it("shows Dasbor IT for dashboard:read only, after Penugasan Tiket (AC1, AC2)", () => {
        const can = canFrom([PERMISSIONS.ticketing.dashboardRead]);
        expect(titlesOf(filterSidebarGroups(SIDEBAR_GROUPS, can))).toEqual(["Dashboard", "Dasbor IT"]);
        const both = canFrom([PERMISSIONS.ticketing.dashboardRead, PERMISSIONS.ticketing.ticketReadAll]);
        expect(titlesOf(filterSidebarGroups(SIDEBAR_GROUPS, both))).toEqual(["Dashboard", "Penugasan Tiket", "Dasbor IT"]);
    });

    it("names one counter on each entry that has one, and none on Dasbor IT (BR1)", () => {
        const counters = Object.fromEntries(
            SIDEBAR_GROUPS.flatMap((group) => group.items).filter((item) => item.title).map((item) => [item.title, item.counter]),
        );
        expect(counters["Tiket Saya"]).toBe("my_tickets");
        expect(counters["Antrean Saya"]).toBe("worklist");
        expect(counters["Penugasan Tiket"]).toBe("assignment_queue");
        expect(counters["Dasbor IT"]).toBeUndefined();
    });

    it("shows Tiket Saya for ticket:read-own only", () => {
        const can = canFrom([PERMISSIONS.ticketing.ticketReadOwn]);
        expect(titlesOf(filterSidebarGroups(SIDEBAR_GROUPS, can))).toEqual(["Dashboard", "Tiket Saya"]);
    });

    it("shows Penugasan Tiket for ticket:read-all only", () => {
        const can = canFrom([PERMISSIONS.ticketing.ticketReadAll]);
        expect(titlesOf(filterSidebarGroups(SIDEBAR_GROUPS, can))).toEqual(["Dashboard", "Penugasan Tiket"]);
    });

    it.each([
        PERMISSIONS.ticketing.ticketCreate, PERMISSIONS.ticketing.ticketWork, PERMISSIONS.ticketing.ticketCloseAssigned,
    ])("hides every ticket and settings destination for %s", (permission) => {
        expect(titlesOf(filterSidebarGroups(SIDEBAR_GROUPS, canFrom([permission])))).toEqual(["Dashboard"]);
    });

    it("shows Departemen for department:read and Target Bawaan for target-default:read", () => {
        const department = filterSidebarGroups(SIDEBAR_GROUPS, canFrom([PERMISSIONS.ticketing.departmentRead]));
        expect(titlesOf(department)).toEqual(["Dashboard", "Departemen"]);
        const target = filterSidebarGroups(SIDEBAR_GROUPS, canFrom([PERMISSIONS.ticketing.targetDefaultRead]));
        expect(titlesOf(target)).toEqual(["Dashboard", "Target Bawaan"]);
        expect(labelsOf(target)).toEqual([undefined, "Pengaturan"]);
    });

    it("does not show Departemen for department:manage alone", () => {
        const can = canFrom([PERMISSIONS.ticketing.departmentManage]);
        expect(titlesOf(filterSidebarGroups(SIDEBAR_GROUPS, can))).toEqual(["Dashboard"]);
    });

    it("shows every destination for an is_system account (BR8)", () => {
        expect(titlesOf(filterSidebarGroups(SIDEBAR_GROUPS, canFrom([], true)))).toEqual(ALL_TITLES);
    });

    it("shows only Dashboard for a user with no permissions and hides the empty groups", () => {
        const groups = filterSidebarGroups(SIDEBAR_GROUPS, canFrom([]));
        expect(titlesOf(groups)).toEqual(["Dashboard"]);
        expect(labelsOf(groups)).toEqual([undefined]);
    });

    it("AC4: shows no Integrasi API entry and no integration link to a system account or any other key holder", () => {
        const isIntegrationUrl = (url: string) => url.startsWith("/integration");
        const system = filterSidebarGroups(SIDEBAR_GROUPS, canFrom([], true));
        expect(titlesOf(system)).not.toContain("Integrasi API");
        expect(urlsOf(system).some(isIntegrationUrl)).toBe(false);
        const everyKey = filterSidebarGroups(SIDEBAR_GROUPS, canFrom(getAllPermissionKeys()));
        expect(titlesOf(everyKey)).not.toContain("Integrasi API");
        expect(urlsOf(everyKey).some(isIntegrationUrl)).toBe(false);
        expect(urlsOf(SIDEBAR_GROUPS).some(isIntegrationUrl)).toBe(false);
    });

    it("shows Log Aktivitas only for ticketing:activity-log:read", () => {
        const groups = filterSidebarGroups(SIDEBAR_GROUPS, canFrom([PERMISSIONS.ticketing.activityLogRead]));
        expect(titlesOf(groups)).toEqual(["Dashboard", "Log Aktivitas"]);
    });

    it("links each item to its route and gives it an icon for the collapsed rail", () => {
        const leaves = SIDEBAR_GROUPS.flatMap((group) => group.items);
        expect(leaves.map((item) => item.url)).toEqual(ALL_URLS);
        for (const item of leaves) expect(item.icon).toBeDefined();
    });
});

describe("home gate of the entry Dashboard (D4, BR12)", () => {
    const everything = canFrom(getAllPermissionKeys());

    it.each<HomeKind>(["assignments", "worklist", "mine", "denied"])("hides Dashboard when the home page is %s", (home) => {
        expect(titlesOf(filterSidebarGroups(SIDEBAR_GROUPS, everything, home))).not.toContain("Dashboard");
    });

    it("hides Dashboard when the home kind is unknown, whatever keys the person holds", () => {
        expect(titlesOf(filterGroupsByHome(SIDEBAR_GROUPS, everything, undefined))).not.toContain("Dashboard");
        expect(titlesOf(filterGroupsByHome(SIDEBAR_GROUPS, everything))).not.toContain("Dashboard");
    });

    it("shows Dashboard when the home page is the greeting page, first in the menu", () => {
        expect(titlesOf(filterSidebarGroups(SIDEBAR_GROUPS, canFrom([]), "dashboard"))).toEqual(["Dashboard"]);
    });
});

describe("filterSidebarItems", () => {
    const tree: SidebarItemConfig[] = [
        { label: "Section" },
        {
            title: "Branch",
            perm: PERMISSIONS.ticketing.activityLogRead,
            items: [
                { title: "Open child", url: "/open" },
                { title: "Gated child", url: "/gated", perm: PERMISSIONS.ticketing.departmentRead },
            ],
        },
        { title: "Both keys", url: "/both", allOf: [PERMISSIONS.ticketing.activityLogRead, PERMISSIONS.ticketing.departmentRead] },
    ];

    it("keeps a branch with the children the user may see", () => {
        const kept = filterSidebarItems(tree, canFrom([PERMISSIONS.ticketing.activityLogRead]));
        expect(titlesOf([{ items: kept }])).toEqual(["Branch", "Open child"]);
    });

    it("drops a branch whose gate fails and prunes the label that led it", () => {
        expect(filterSidebarItems(tree, canFrom([]))).toEqual([]);
    });

    it("requires every allOf key in addition to the any-of gate", () => {
        const one = filterSidebarItems(tree, canFrom([PERMISSIONS.ticketing.activityLogRead]));
        expect(titlesOf([{ items: one }])).not.toContain("Both keys");
        const both = filterSidebarItems(tree, canFrom([PERMISSIONS.ticketing.activityLogRead, PERMISSIONS.ticketing.departmentRead]));
        expect(titlesOf([{ items: both }])).toContain("Both keys");
    });
});
