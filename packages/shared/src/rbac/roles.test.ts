import { describe, expect, test } from "bun:test";
import { PERMISSIONS } from "./permissions.ts";
import { TICKETING_ROLES, deriveRole } from "./roles.ts";

const REQUESTER = PERMISSIONS.ticketing.roleRequester;
const IT_STAFF = PERMISSIONS.ticketing.roleItStaff;
const IT_ADMIN = PERMISSIONS.ticketing.roleItAdmin;

describe("deriveRole from the key list (the session)", () => {
    test("the three roles are requester, it_staff, and it_admin", () => {
        expect([...TICKETING_ROLES]).toEqual(["requester", "it_staff", "it_admin"]);
    });

    test("one role key gives its role (BR1)", () => {
        expect(deriveRole({ is_system: false, permissions: [REQUESTER] })).toBe("requester");
        expect(deriveRole({ is_system: false, permissions: [IT_STAFF] })).toBe("it_staff");
        expect(deriveRole({ is_system: false, permissions: [IT_ADMIN] })).toBe("it_admin");
    });

    test("several role keys give one role: IT Admin, then IT Staff, then Requester (BR2)", () => {
        expect(deriveRole({ is_system: false, permissions: [REQUESTER, IT_STAFF] })).toBe("it_staff");
        expect(deriveRole({ is_system: false, permissions: [IT_STAFF, REQUESTER, IT_ADMIN] })).toBe("it_admin");
        expect(deriveRole({ is_system: false, permissions: [REQUESTER, IT_ADMIN] })).toBe("it_admin");
    });

    test("no role key and no is_system gives no role (BR3)", () => {
        expect(deriveRole({ is_system: false, permissions: [] })).toBeNull();
        expect(deriveRole({ is_system: false, permissions: ["ticketing:activity-log:read", "ticketing:integration:read"] })).toBeNull();
    });

    test("is_system without a role key gives it_admin (BR14)", () => {
        expect(deriveRole({ is_system: true, permissions: [] })).toBe("it_admin");
        expect(deriveRole({ is_system: true, permissions: ["ticketing:activity-log:read"] })).toBe("it_admin");
    });

    test("is_system with a role key follows the key order, not the flag (BR14)", () => {
        expect(deriveRole({ is_system: true, permissions: [REQUESTER] })).toBe("requester");
        expect(deriveRole({ is_system: true, permissions: [IT_STAFF] })).toBe("it_staff");
    });

    test("an unknown or foreign key is not a role key", () => {
        expect(deriveRole({ is_system: false, permissions: ["ticketing:role:other", "role:it-admin"] })).toBeNull();
    });
});

describe("deriveRole from the three flags (a person row)", () => {
    const flags = { holds_requester_key: false, holds_it_staff_key: false, holds_it_admin_key: false };

    test("follows the same order and rules as the key list", () => {
        expect(deriveRole({ is_system: false, ...flags })).toBeNull();
        expect(deriveRole({ is_system: false, ...flags, holds_requester_key: true })).toBe("requester");
        expect(deriveRole({ is_system: false, ...flags, holds_requester_key: true, holds_it_staff_key: true })).toBe("it_staff");
        expect(deriveRole({ is_system: false, ...flags, holds_requester_key: true, holds_it_admin_key: true })).toBe("it_admin");
        expect(deriveRole({ is_system: true, ...flags })).toBe("it_admin");
        expect(deriveRole({ is_system: true, ...flags, holds_requester_key: true })).toBe("requester");
    });
});
