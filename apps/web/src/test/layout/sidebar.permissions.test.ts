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

/** Any-of semantics, like `usePermissions().hasAny`. */
function canFrom(perms: string[]): PermPredicate {
    const set = new Set(perms);
    return (perm) => {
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

const ALL_TITLES = ["Dashboard", "Integrasi API", "Log Aktivitas", "Departemen"];
const ALL_URLS = ["/", "/integration-client", "/activity-log", "/department"];

describe("sidebar tree", () => {
    it("holds the ticket destinations alongside the foundation and department destinations", () => {
        expect(titlesOf(SIDEBAR_GROUPS)).toEqual(["Dashboard", "Tiket Saya", "Antrean Saya", "Penugasan Tiket", "Dasbor IT", ...ALL_TITLES.slice(1), "Target Bawaan"]);
    });

    it("has no Data master group: the catalog screens of the DRP foundation are removed (plan AC6)", () => {
        expect(labelsOf(SIDEBAR_GROUPS)).toEqual([undefined, "Administrasi", "Pengaturan"]);
        expect(SIDEBAR_GROUPS.some((group) => group.label === "Data master")).toBe(false);
    });

    it("shows every destination to a person who holds every key", () => {
        const groups = filterSidebarGroups(SIDEBAR_GROUPS, canFrom(getAllPermissionKeys()));
        expect(titlesOf(groups)).toEqual(["Dashboard", "Tiket Saya", "Antrean Saya", "Penugasan Tiket", "Dasbor IT", ...ALL_TITLES.slice(1), "Target Bawaan"]);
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

    it("shows only Dashboard for a user with no permissions and hides the empty groups", () => {
        const groups = filterSidebarGroups(SIDEBAR_GROUPS, canFrom([]));
        expect(titlesOf(groups)).toEqual(["Dashboard"]);
        expect(labelsOf(groups)).toEqual([undefined]);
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
        expect(leaves.map((item) => item.url)).toEqual(["/", "/ticket", "/ticket/worklist", "/ticket/assignment", "/ticket/dashboard", ...ALL_URLS.slice(1), "/ticket/target-default"]);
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
