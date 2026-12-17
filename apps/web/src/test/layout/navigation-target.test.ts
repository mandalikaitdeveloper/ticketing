import { describe, expect, it } from "vitest";
import { navigationTarget } from "@/components/layout/navigation-target";

describe("navigation destinations", () => {
    it("returns the internal url as the destination", () => {
        for (const to of ["/", "/me", "/activity-log", "/integration-client", "/holiday", "/category"]) {
            expect(navigationTarget({ url: to })).toEqual({ to });
        }
    });

    it.each([undefined, "https://example.com", "//example.com", "javascript:alert(1)"])("rejects a missing or external destination %s", url => {
        expect(navigationTarget({ url })).toBeNull();
    });
});
