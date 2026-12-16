/** @vitest-environment jsdom */
import { describe, expect, it } from "vitest";
import { isPathActive } from "@/components/layout/sidebar.config";

describe("Sidebar Navigation", () => {
    it("isPathActive behaves correctly for /activity-log", () => {
        expect(isPathActive("/activity-log", "/activity-log")).toBe(true);
        expect(isPathActive("/activity-log?page=1", "/activity-log")).toBe(true);
        expect(isPathActive("/activity-log/detail", "/activity-log")).toBe(true);
    });

    it("isPathActive keeps the root link active only on the root path", () => {
        expect(isPathActive("/activity-log", "/")).toBe(false);
    });
});
