/** @vitest-environment jsdom */
import { createStore } from "jotai";
import { describe, expect, it } from "vitest";
import { requireDepartmentPermission } from "@/app/(application)/department/index";
import { currentUserAtom } from "@/features/auth/auth.store";
import { makeSession } from "@/test/auth/session.fixture";
import { PERMISSIONS } from "@/shared/permissions";

describe("department route guard", () => {
    it("waits for the session bootstrap", () => {
        expect(() => requireDepartmentPermission(createStore())).not.toThrow();
    });

    it.each([makeSession(), makeSession({ permissions: [PERMISSIONS.ticketing.roleRequester] }),
        makeSession({ permissions: [PERMISSIONS.ticketing.roleItStaff] })])("redirects users without the IT Admin grant", (session) => {
        const store = createStore();
        store.set(currentUserAtom, session);
        expect(() => requireDepartmentPermission(store)).toThrow();
    });

    it.each([makeSession({ permissions: [PERMISSIONS.ticketing.roleItAdmin] }),
        makeSession({ is_system: true })])("allows IT Admin and system accounts", (session) => {
        const store = createStore();
        store.set(currentUserAtom, session);
        expect(() => requireDepartmentPermission(store)).not.toThrow();
    });
});
