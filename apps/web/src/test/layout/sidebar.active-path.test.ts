import { describe, expect, it } from "vitest";
import { isPathActive } from "@/components/layout/sidebar.config";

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
