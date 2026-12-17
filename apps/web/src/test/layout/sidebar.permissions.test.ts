import { describe, expect, it } from "vitest";
import {
    SIDEBAR_GROUPS,
    filterSidebarGroups,
    filterSidebarItems,
    type SidebarGroupConfig,
    type SidebarItemConfig,
    type PermPredicate,
} from "@/components/layout/sidebar.config";
import { PERMISSIONS, getAllPermissionKeys } from "@/shared/permissions";

/** Any-of semantics, like `usePermissions().hasAny`; `isSuperAdmin` stands for "holds every key" in these fixtures. */
function canFrom(perms: string[], isSuperAdmin = false): PermPredicate {
    const set = new Set(perms);
    return (perm) => {
        if (isSuperAdmin) return true;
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

function labelsOf(groups: SidebarGroupConfig[]): Array<string | undefined> {
    return groups.map((group) => group.label);
}

const ALL_TITLES = ["Dashboard", "Kalender IT", "Integrasi API", "Log Aktivitas"];
const ALL_URLS = ["/", "/it-calendar", "/integration-client", "/activity-log"];

describe("sidebar tree", () => {
    it("holds Dashboard, Kalender IT, Integrasi API, and Log Aktivitas (ADR 0011 item 5, S11)", () => {
        expect(titlesOf(SIDEBAR_GROUPS)).toEqual(ALL_TITLES);
    });

    it("has no Data master group: the catalog screens of the DRP foundation are removed (plan AC6)", () => {
        expect(labelsOf(SIDEBAR_GROUPS)).toEqual([undefined, "Administrasi"]);
        expect(SIDEBAR_GROUPS.some((group) => group.label === "Data master")).toBe(false);
    });

    it("shows every destination for a session with every registry key", () => {
        const groups = filterSidebarGroups(SIDEBAR_GROUPS, canFrom(getAllPermissionKeys()));
        expect(titlesOf(groups)).toEqual(ALL_TITLES);
        expect(groups.flatMap((group) => group.items).map((item) => item.url)).toEqual(ALL_URLS);
    });

    it("shows every destination for a super-admin via bypass", () => {
        expect(titlesOf(filterSidebarGroups(SIDEBAR_GROUPS, canFrom([], true)))).toEqual(ALL_TITLES);
    });

    it("shows only Dashboard for a user with no permissions and hides the empty groups", () => {
        const groups = filterSidebarGroups(SIDEBAR_GROUPS, canFrom([]));
        expect(titlesOf(groups)).toEqual(["Dashboard"]);
        expect(labelsOf(groups)).toEqual([undefined]);
    });

    it("AC40: shows Kalender IT for ticketing:calendar:read, whatever other key the person holds", () => {
        const requester = [PERMISSIONS.ticketing.calendarRead, PERMISSIONS.ticketing.ticketReadOwn];
        const staff = [PERMISSIONS.ticketing.calendarRead, PERMISSIONS.ticketing.ticketReadAssigned];
        const admin = [PERMISSIONS.ticketing.calendarRead, PERMISSIONS.ticketing.ticketReadAll];
        for (const keys of [requester, staff, admin]) {
            expect(titlesOf(filterSidebarGroups(SIDEBAR_GROUPS, canFrom(keys)))).toEqual(["Dashboard", "Kalender IT"]);
        }
        expect(titlesOf(filterSidebarGroups(SIDEBAR_GROUPS, canFrom([], true)))).toContain("Kalender IT");
    });

    it("AC40: hides Kalender IT for a person without ticketing:calendar:read", () => {
        const noKey = [PERMISSIONS.ticketing.ticketReadOwn, PERMISSIONS.ticketing.categoryRead];
        expect(titlesOf(filterSidebarGroups(SIDEBAR_GROUPS, canFrom(noKey)))).toEqual(["Dashboard"]);
    });

    it("shows Integrasi API only for ticketing:integration:read", () => {
        const groups = filterSidebarGroups(SIDEBAR_GROUPS, canFrom([PERMISSIONS.ticketing.integrationRead]));
        expect(titlesOf(groups)).toEqual(["Dashboard", "Integrasi API"]);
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

describe("filterSidebarItems", () => {
    const tree: SidebarItemConfig[] = [
        { label: "Section" },
        {
            title: "Branch",
            perm: PERMISSIONS.ticketing.activityLogRead,
            items: [
                { title: "Open child", url: "/open" },
                { title: "Gated child", url: "/gated", perm: PERMISSIONS.ticketing.integrationRead },
            ],
        },
        { title: "Both keys", url: "/both", allOf: [PERMISSIONS.ticketing.activityLogRead, PERMISSIONS.ticketing.integrationRead] },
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
        const both = filterSidebarItems(tree, canFrom([PERMISSIONS.ticketing.activityLogRead, PERMISSIONS.ticketing.integrationRead]));
        expect(titlesOf([{ items: both }])).toContain("Both keys");
    });
});
