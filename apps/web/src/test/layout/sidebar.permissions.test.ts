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

/** Any-of semantics, like `usePermissions().hasAny`; a super-admin bypasses every gate. */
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

const ALL_TITLES = ["Dashboard", "Daftar Produk", "Gudang", "Outlet", "FG Grouping", "Integrasi API", "Log Aktivitas"];

describe("sidebar tree", () => {
    it("holds Dashboard, Daftar Produk, Gudang, Outlet, FG Grouping, Integrasi API, and Log Aktivitas", () => {
        expect(titlesOf(SIDEBAR_GROUPS)).toEqual(ALL_TITLES);
    });

    it("puts Daftar Produk, Gudang, Outlet, then FG Grouping under Data master with their read keys (AC21, AC25; FG Grouping AC4)", () => {
        const group = SIDEBAR_GROUPS.find((candidate) => candidate.label === "Data master");
        expect(group?.items).toEqual([
            expect.objectContaining({
                title: "Daftar Produk",
                url: "/finished-goods",
                perm: PERMISSIONS.ticketing.finishedGoodsRead,
            }),
            expect.objectContaining({
                title: "Gudang",
                url: "/warehouse",
                perm: PERMISSIONS.ticketing.warehouseRead,
            }),
            expect.objectContaining({
                title: "Outlet",
                url: "/outlet",
                perm: PERMISSIONS.ticketing.outletRead,
            }),
            expect.objectContaining({
                title: "FG Grouping",
                url: "/fg-grouping",
                perm: PERMISSIONS.ticketing.fgGroupingRead,
            }),
        ]);
        for (const item of group?.items ?? []) expect(item.icon).toBeDefined();
    });

    it("has no Inventori group (AC21)", () => {
        expect(labelsOf(SIDEBAR_GROUPS)).toEqual([undefined, "Data master", "Administrasi"]);
        expect(SIDEBAR_GROUPS.some((group) => group.label === "Inventori")).toBe(false);
    });

    it("shows all six for a user with every gating key", () => {
        const groups = filterSidebarGroups(
            SIDEBAR_GROUPS,
            canFrom([
                PERMISSIONS.ticketing.activityLogRead,
                PERMISSIONS.ticketing.integrationRead,
                PERMISSIONS.ticketing.finishedGoodsRead,
                PERMISSIONS.ticketing.warehouseRead,
                PERMISSIONS.ticketing.outletRead,
                PERMISSIONS.ticketing.fgGroupingRead,
            ]),
        );
        expect(titlesOf(groups)).toEqual(ALL_TITLES);
        expect(labelsOf(groups)).toEqual([undefined, "Data master", "Administrasi"]);
    });

    it("shows every destination for a session with every registry key", () => {
        const groups = filterSidebarGroups(SIDEBAR_GROUPS, canFrom(getAllPermissionKeys()));
        expect(titlesOf(groups)).toEqual(ALL_TITLES);
        expect(groups.flatMap((group) => group.items).map((item) => item.url)).toEqual([
            "/",
            "/finished-goods",
            "/warehouse",
            "/outlet",
            "/fg-grouping",
            "/integration-client",
            "/activity-log",
        ]);
    });

    it("shows every destination for a super-admin via bypass", () => {
        expect(titlesOf(filterSidebarGroups(SIDEBAR_GROUPS, canFrom([], true)))).toEqual(ALL_TITLES);
    });

    it("shows only Dashboard for a user with no permissions and hides the empty groups", () => {
        const groups = filterSidebarGroups(SIDEBAR_GROUPS, canFrom([]));
        expect(titlesOf(groups)).toEqual(["Dashboard"]);
        expect(labelsOf(groups)).toEqual([undefined]);
    });

    it("shows Daftar Produk and its Data master group only for drp:finished-goods:read", () => {
        const groups = filterSidebarGroups(SIDEBAR_GROUPS, canFrom([PERMISSIONS.ticketing.finishedGoodsRead]));
        expect(titlesOf(groups)).toEqual(["Dashboard", "Daftar Produk"]);
        expect(labelsOf(groups)).toEqual([undefined, "Data master"]);
    });

    it("shows Gudang and its Data master group only for drp:warehouse:read (AC5)", () => {
        const groups = filterSidebarGroups(SIDEBAR_GROUPS, canFrom([PERMISSIONS.ticketing.warehouseRead]));
        expect(titlesOf(groups)).toEqual(["Dashboard", "Gudang"]);
        expect(labelsOf(groups)).toEqual([undefined, "Data master"]);
    });

    it("hides Gudang for a user with the finished goods key but not the warehouse key (AC5)", () => {
        const groups = filterSidebarGroups(SIDEBAR_GROUPS, canFrom([PERMISSIONS.ticketing.finishedGoodsRead]));
        expect(titlesOf(groups)).not.toContain("Gudang");
    });

    it("shows Daftar Produk, then Gudang, for a user with both read keys", () => {
        const groups = filterSidebarGroups(
            SIDEBAR_GROUPS,
            canFrom([PERMISSIONS.ticketing.finishedGoodsRead, PERMISSIONS.ticketing.warehouseRead]),
        );
        expect(titlesOf(groups)).toEqual(["Dashboard", "Daftar Produk", "Gudang"]);
        expect(labelsOf(groups)).toEqual([undefined, "Data master"]);
    });

    it("shows Outlet and its Data master group only for drp:outlet:read (AC25)", () => {
        const groups = filterSidebarGroups(SIDEBAR_GROUPS, canFrom([PERMISSIONS.ticketing.outletRead]));
        expect(titlesOf(groups)).toEqual(["Dashboard", "Outlet"]);
        expect(labelsOf(groups)).toEqual([undefined, "Data master"]);
    });

    it("hides Outlet for a user with the warehouse key but not the outlet key (AC25)", () => {
        const groups = filterSidebarGroups(SIDEBAR_GROUPS, canFrom([PERMISSIONS.ticketing.warehouseRead]));
        expect(titlesOf(groups)).toEqual(["Dashboard", "Gudang"]);
    });

    it("hides Gudang for a user with the outlet key but not the warehouse key", () => {
        const groups = filterSidebarGroups(SIDEBAR_GROUPS, canFrom([PERMISSIONS.ticketing.outletRead]));
        expect(titlesOf(groups)).not.toContain("Gudang");
    });

    it("shows Daftar Produk, Gudang, then Outlet in the Data master order (BR15)", () => {
        const groups = filterSidebarGroups(
            SIDEBAR_GROUPS,
            canFrom([PERMISSIONS.ticketing.outletRead, PERMISSIONS.ticketing.warehouseRead, PERMISSIONS.ticketing.finishedGoodsRead]),
        );
        expect(titlesOf(groups)).toEqual(["Dashboard", "Daftar Produk", "Gudang", "Outlet"]);
    });

    it("shows FG Grouping and its Data master group only for drp:fg-grouping:read (AC4)", () => {
        const groups = filterSidebarGroups(SIDEBAR_GROUPS, canFrom([PERMISSIONS.ticketing.fgGroupingRead]));
        expect(titlesOf(groups)).toEqual(["Dashboard", "FG Grouping"]);
        expect(labelsOf(groups)).toEqual([undefined, "Data master"]);
    });

    it("hides FG Grouping for a user with the other Data master keys but not its own (AC4)", () => {
        const groups = filterSidebarGroups(
            SIDEBAR_GROUPS,
            canFrom([PERMISSIONS.ticketing.finishedGoodsRead, PERMISSIONS.ticketing.warehouseRead]),
        );
        expect(titlesOf(groups)).not.toContain("FG Grouping");
        expect(titlesOf(groups)).toEqual(["Dashboard", "Daftar Produk", "Gudang"]);
    });

    it("shows FG Grouping right after Gudang for a user with all three Data master keys", () => {
        const groups = filterSidebarGroups(
            SIDEBAR_GROUPS,
            canFrom([PERMISSIONS.ticketing.finishedGoodsRead, PERMISSIONS.ticketing.warehouseRead, PERMISSIONS.ticketing.fgGroupingRead]),
        );
        expect(titlesOf(groups)).toEqual(["Dashboard", "Daftar Produk", "Gudang", "FG Grouping"]);
    });

    it("hides Data master for the other read keys", () => {
        const groups = filterSidebarGroups(
            SIDEBAR_GROUPS,
            canFrom([PERMISSIONS.ticketing.integrationRead, PERMISSIONS.ticketing.activityLogRead]),
        );
        expect(titlesOf(groups)).not.toContain("Daftar Produk");
        expect(titlesOf(groups)).not.toContain("Gudang");
        expect(titlesOf(groups)).not.toContain("Outlet");
        expect(titlesOf(groups)).not.toContain("FG Grouping");
        expect(labelsOf(groups)).not.toContain("Data master");
    });

    it("shows Integrasi API only for drp:integration:read", () => {
        const groups = filterSidebarGroups(SIDEBAR_GROUPS, canFrom([PERMISSIONS.ticketing.integrationRead]));
        expect(titlesOf(groups)).toEqual(["Dashboard", "Integrasi API"]);
    });

    it("shows Log Aktivitas only for drp:activity-log:read", () => {
        const groups = filterSidebarGroups(SIDEBAR_GROUPS, canFrom([PERMISSIONS.ticketing.activityLogRead]));
        expect(titlesOf(groups)).toEqual(["Dashboard", "Log Aktivitas"]);
    });

    it("links each item to its route and gives it an icon for the collapsed rail", () => {
        const leaves = SIDEBAR_GROUPS.flatMap((group) => group.items);
        expect(leaves.map((item) => item.url)).toEqual([
            "/",
            "/finished-goods",
            "/warehouse",
            "/outlet",
            "/fg-grouping",
            "/integration-client",
            "/activity-log",
        ]);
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
