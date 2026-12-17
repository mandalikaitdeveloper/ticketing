import { describe, expect, it } from "vitest";
import { SIDEBAR_GROUPS, isPathActive, isSidebarLeafActive } from "@/components/layout/sidebar.config";

describe("sidebar leaf active state of the /ticket entries", () => {
    const leaf = (title: string) => {
        const item = SIDEBAR_GROUPS.flatMap((group) => group.items).find((entry) => entry.title === title);
        if (!item) throw new Error(`no sidebar item ${title}`);
        return item;
    };
    const activeOn = (title: string, path: string) => isSidebarLeafActive(leaf(title), path, {});

    it.each(["/ticket", "/ticket/12", "/ticket/new"])("keeps Tiket Saya active on %s", (path) => {
        expect(activeOn("Tiket Saya", path)).toBe(true);
    });

    it.each(["/ticket/dashboard", "/ticket/assignment", "/ticket/worklist", "/ticket/target-default"])(
        "does not mark Tiket Saya active on %s",
        (path) => {
            expect(activeOn("Tiket Saya", path)).toBe(false);
        },
    );

    it("marks the own entry active on its path", () => {
        expect(activeOn("Dasbor IT", "/ticket/dashboard")).toBe(true);
        expect(activeOn("Penugasan Tiket", "/ticket/assignment")).toBe(true);
        expect(activeOn("Target Bawaan", "/ticket/target-default")).toBe(true);
    });
});

describe("isPathActive", () => {
    it("matches an exact path", () => {
        expect(isPathActive("/activity-log", "/activity-log")).toBe(true);
    });

    it("matches a nested path below the target", () => {
        expect(isPathActive("/integration-client/some-client-id", "/integration-client")).toBe(true);
    });

    it("does not match a sibling that only shares a prefix", () => {
        expect(isPathActive("/activity-logs", "/activity-log")).toBe(false);
    });

    it("root path only matches exactly", () => {
        expect(isPathActive("/", "/")).toBe(true);
        expect(isPathActive("/activity-log", "/")).toBe(false);
    });
});
