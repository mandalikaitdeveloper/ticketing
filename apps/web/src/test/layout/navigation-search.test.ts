import { describe, expect, it } from "vitest";
import { buildNavigationCatalog, searchNavigation } from "@/components/layout/navigation-search";
import { ACCOUNT_MENU_ITEMS } from "@/components/layout/account-menu.config";
import { filterSidebarGroups, filterSidebarItems, SIDEBAR_GROUPS, type SidebarGroupConfig } from "@/components/layout/sidebar.config";
import { PERMISSIONS } from "@/shared/permissions";

const catalog = () => buildNavigationCatalog(filterSidebarGroups(SIDEBAR_GROUPS, () => true), ACCOUNT_MENU_ITEMS);

describe("navigation catalog", () => {
    it("keeps source order, skips headings, and includes account links last", () => {
        const groups: SidebarGroupConfig[] = [{ label: "Master", items: [
            { label: "Heading" }, { title: "Parent", items: [{ title: "Child", url: "/child" }] },
            { title: "Other", url: "/other" }, { title: "External", url: "https://example.com" },
        ] }];
        const entries = buildNavigationCatalog(groups, [{ title: "Profile", url: "/me" }]);
        expect(entries.map(entry => entry.title)).toEqual(["Child", "Other", "Profile"]);
        expect(entries[0]?.context).toBe("Master › Parent");
        expect(entries.at(-1)?.group).toBe("Akun Saya");
    });

    it("merges two items with the same destination into one entry", () => {
        const entries = buildNavigationCatalog([{ label: "Admin", items: [
            { title: "Satu", url: "/same" }, { title: "Dua", url: "/same" },
        ] }], []);
        expect(entries).toHaveLength(1);
        expect(searchNavigation(entries, "dua")).toEqual(entries);
    });

    it("finds one Dasbor IT and no greeting entry (dashboard AC1, AC3)", () => {
        expect(searchNavigation(catalog(), "dasbor").map(entry => [entry.title, entry.item.url])).toEqual([["Dasbor IT", "/ticket/dashboard"]]);
        expect(catalog().map(entry => entry.item.url)).not.toContain("/");
    });

    it("lists every destination once", () => {
        expect(catalog().map(entry => entry.item.url)).toEqual([
            "/ticket/dashboard",
            "/ticket",
            "/ticket/worklist",
            "/ticket/assignment",
            "/it-calendar",
            "/activity-log",
            "/department",
            "/ticket/target-default",
            "/holiday",
            "/category",
            "/me",
        ]);
    });

    it("AC4: finds no Integrasi API destination for a person who holds every key", () => {
        expect(searchNavigation(catalog(), "integrasi")).toEqual([]);
        expect(catalog().map(entry => entry.title)).not.toContain("Integrasi API");
    });

    it("finds Kalender IT by its title and keeps it out of the catalog without calendar:read", () => {
        const results = searchNavigation(catalog(), "kalender");
        expect(results.map(entry => [entry.title, entry.item.url])).toEqual([["Kalender IT", "/it-calendar"]]);
        const without = buildNavigationCatalog(filterSidebarGroups(SIDEBAR_GROUPS, () => false), []);
        expect(searchNavigation(without, "kalender")).toEqual([]);
    });

    it("finds Hari Libur and Kategori under Pengaturan, each gated by its own key", () => {
        const results = searchNavigation(catalog(), "pengaturan").map(entry => entry.item.url);
        expect(results).toEqual(["/department", "/ticket/target-default", "/holiday", "/category"]);
        const can = (keys: string | string[]) => (Array.isArray(keys) ? keys : [keys]).includes(PERMISSIONS.ticketing.holidayRead);
        const only = buildNavigationCatalog(filterSidebarGroups(SIDEBAR_GROUPS, can), []);
        expect(searchNavigation(only, "kategori")).toEqual([]);
        expect(searchNavigation(only, "libur").map(entry => entry.item.url)).toEqual(["/holiday"]);
    });

    it("builds only from permission-filtered inputs", () => {
        const can = (keys: string | string[]) => (Array.isArray(keys) ? keys : [keys]).includes(PERMISSIONS.ticketing.activityLogRead);
        const entries = buildNavigationCatalog(filterSidebarGroups(SIDEBAR_GROUPS, can), filterSidebarItems(ACCOUNT_MENU_ITEMS, can));
        expect(searchNavigation(entries, "log").map(entry => entry.title)).toEqual(["Log Aktivitas"]);
        expect(searchNavigation(entries, "integrasi")).toEqual([]);
    });
});

describe("local navigation matching", () => {
    it("normalizes case, whitespace, punctuation, and word prefixes across parents", () => {
        const results = searchNavigation(catalog(), "  ADMINistrasi--log   ");
        expect(results.map(entry => entry.title)).toEqual(["Log Aktivitas"]);
    });

    it("treats blank input as the full catalog and rejects unmatched or URL input", () => {
        const entries = catalog();
        for (const query of ["", " \n ", "---"]) expect(searchNavigation(entries, query)).toEqual(entries);
        for (const query of ["zzzz", "https://evil.example", "<script>alert(1)</script>"]) expect(searchNavigation(entries, query)).toEqual([]);
    });
});
