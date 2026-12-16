import { describe, expect, it } from "vitest";
import { TICKETING_ROLES } from "@ticketing/shared/rbac/roles";
import { ROLE_LABELS } from "@/features/me/me.labels";

describe("Ticketing role labels", () => {
    it("renders the Indonesian labels for each role returned by the session", () => {
        expect(TICKETING_ROLES.map((role) => ROLE_LABELS[role])).toEqual([
            "Pemohon", "Staf IT", "Admin IT",
        ]);
    });
});
