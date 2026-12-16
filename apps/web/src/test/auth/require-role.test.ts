/** @vitest-environment jsdom */
import { createStore } from "jotai";
import { describe, expect, it } from "vitest";
import { currentUserAtom } from "@/features/auth/auth.store";
import { requireAnyRole, requireRole } from "@/features/auth/require-role";
import { ApiClientError } from "@/lib/api";
import { PERMISSIONS } from "@/shared/permissions";
import { makeSession } from "./session.fixture";

const requester = PERMISSIONS.ticketing.roleRequester;
const itStaff = PERMISSIONS.ticketing.roleItStaff;
const itAdmin = PERMISSIONS.ticketing.roleItAdmin;

describe("S5 ticket reader guard", () => {
    it("permits both reader roles and a system IT Admin without a role key", () => {
        const store = createStore();
        const guard = () => requireAnyRole(store, [["requester", requester], ["it_admin", itAdmin]]);
        for (const session of [makeSession({ permissions: [requester] }), makeSession({ permissions: [itAdmin] }), makeSession({ is_system: true })]) {
            store.set(currentUserAtom, session);
            expect(guard).not.toThrow();
        }
        store.set(currentUserAtom, makeSession({ role: "it_staff", permissions: [requester, itStaff] }));
        expect(guard).toThrow(expect.objectContaining({ status: 403 }));
    });
});

describe("Requester route guard", () => {
    it("allows the loaded Requester and waits before identity bootstrap", () => {
        const store = createStore();
        expect(() => requireRole(store, "requester", requester)).not.toThrow();
        store.set(currentUserAtom, makeSession({ permissions: [requester] }));
        expect(() => requireRole(store, "requester", requester)).not.toThrow();
    });

    it.each([
        { is_system: true },
        { permissions: [requester, itStaff] },
        { permissions: [PERMISSIONS.ticketing.roleItAdmin] },
        { role: "requester" as const, permissions: [] },
    ])("returns the standard 403 for %o", (session) => {
        const store = createStore();
        store.set(currentUserAtom, makeSession(session));
        expect(() => requireRole(store, "requester", requester)).toThrow(ApiClientError);
        expect(() => requireRole(store, "requester", requester)).toThrow(expect.objectContaining({ status: 403 }));
    });
});
