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

const ALL_TITLES = ["Dashboard", "Integrasi API", "Log Aktivitas", "Departemen"];
const ALL_URLS = ["/", "/integration-client", "/activity-log", "/department"];

describe("sidebar tree", () => {
    it("holds the ticket destinations alongside the foundation and department destinations", () => {
        expect(titlesOf(SIDEBAR_GROUPS)).toEqual(["Dashboard", "Tiket Saya", "Penugasan Tiket", ...ALL_TITLES.slice(1), "Target Bawaan"]);
    });

    it("has no Data master group: the catalog screens of the DRP foundation are removed (plan AC6)", () => {
        expect(labelsOf(SIDEBAR_GROUPS)).toEqual([undefined, "Administrasi", "Pengaturan"]);
        expect(SIDEBAR_GROUPS.some((group) => group.label === "Data master")).toBe(false);
    });

    it("hides the requester destination when the role has not loaded", () => {
        const groups = filterSidebarGroups(SIDEBAR_GROUPS, canFrom(getAllPermissionKeys()));
        expect(titlesOf(groups)).toEqual(ALL_TITLES);
        expect(groups.flatMap((group) => group.items).map((item) => item.url)).toEqual(ALL_URLS);
    });

    it("keeps the requester destination hidden from a system account without a requester role", () => {
        expect(titlesOf(filterSidebarGroups(SIDEBAR_GROUPS, canFrom([], true)))).toEqual(ALL_TITLES);
    });

    it("shows Tiket Saya only when the role and grant both match", () => {
        const can = canFrom([PERMISSIONS.ticketing.roleRequester]);
        expect(titlesOf(filterSidebarGroups(SIDEBAR_GROUPS, can, "requester"))).toEqual(["Dashboard", "Tiket Saya"]);
        expect(titlesOf(filterSidebarGroups(SIDEBAR_GROUPS, can, "it_staff"))).toEqual(["Dashboard"]);
        expect(titlesOf(filterSidebarGroups(SIDEBAR_GROUPS, canFrom([]), "requester"))).toEqual(["Dashboard"]);
    });

    it.each([PERMISSIONS.ticketing.roleRequester, PERMISSIONS.ticketing.roleItStaff])("hides Pengaturan for %s", (permission) => {
        expect(titlesOf(filterSidebarGroups(SIDEBAR_GROUPS, canFrom([permission])))).toEqual(["Dashboard"]);
    });

    it("shows the assignment and target destinations to IT Admin", () => {
        const groups = filterSidebarGroups(SIDEBAR_GROUPS, canFrom([PERMISSIONS.ticketing.roleItAdmin]), "it_admin");
        expect(titlesOf(groups)).toEqual(["Dashboard", "Penugasan Tiket", "Departemen", "Target Bawaan"]);
        expect(labelsOf(groups)).toEqual([undefined, "Pengaturan"]);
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
        expect(leaves.map((item) => item.url)).toEqual(["/", "/ticket", "/ticket/assignment", ...ALL_URLS.slice(1), "/ticket/target-default"]);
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
