// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { Provider, createStore } from "jotai";
import type { PropsWithChildren } from "react";
import { describe, expect, it } from "vitest";
import { useNavigation } from "@/components/layout/use.navigation";
import type { SidebarItemConfig } from "@/components/layout/sidebar.config";
import { currentUserAtom } from "@/features/auth/auth.store";
import type { ResponseMeSessionDTO } from "@ticketing/shared/me/me.schema";
import { buildNavigationCatalog } from "@/components/layout/navigation-search";
import { PRESET_IT_ADMIN, PRESET_IT_STAFF, PRESET_REQUESTER } from "@ticketing/shared/rbac/permission-presets";
import { makeSession } from "@/test/auth/session.fixture";
import { PERMISSIONS } from "@/shared/permissions";

function user(permissions: string[], extra: Partial<ResponseMeSessionDTO> = {}): ResponseMeSessionDTO {
    return makeSession({ permissions, ...extra });
}

function setup(account: ResponseMeSessionDTO) {
    const store = createStore();
    store.set(currentUserAtom, account);
    const wrapper = ({ children }: PropsWithChildren) => <Provider store={store}>{children}</Provider>;
    return { ...renderHook(useNavigation, { wrapper }), store };
}

function leaves(items: SidebarItemConfig[]): SidebarItemConfig[] {
    return items.flatMap(item => item.items ? leaves(item.items) : item.url ? [item] : []);
}

const urlsOf = (result: { current: ReturnType<typeof useNavigation> }) =>
    result.current.sidebarGroups.flatMap(group => leaves(group.items)).map(item => item.url);

describe("shared navigation visibility", () => {
    it("keeps the own-account link and shows no sidebar entry without permissions", () => {
        const { result } = setup(user([]));
        expect(result.current.accountItems.map(item => item.url)).toEqual(["/me"]);
        expect(urlsOf(result)).toEqual([]);
    });

    it("updates visible menus after permission changes", () => {
        const { result, store } = setup(user([]));
        act(() => store.set(currentUserAtom, user([PERMISSIONS.ticketing.activityLogRead, PERMISSIONS.ticketing.integrationRead])));
        expect(urlsOf(result)).toEqual(["/integration-client", "/activity-log"]);
        act(() => store.set(currentUserAtom, user([])));
        expect(urlsOf(result)).toEqual([]);
    });

    it("shows every non-actor destination to an is_system account, and no actor destination (BR8)", () => {
        const { result } = setup(user([], { is_system: true }));
        // Tiket Saya needs ticket:read-own, an actor key: the system account never gets it.
        expect(urlsOf(result)).toEqual([
            "/ticket/dashboard", "/ticket/assignment", "/it-calendar", "/integration-client", "/activity-log",
            "/department", "/ticket/target-default", "/holiday", "/category",
        ]);
    });

    it("gives the wildcard string no bypass", () => {
        const { result } = setup(user(["*"]));
        expect(urlsOf(result)).toEqual([]);
    });
});

describe("single dashboard entry in the shell (dashboard BR1, BR2, BR6)", () => {
    it.each([
        ["Pemohon preset", PRESET_REQUESTER],
        ["Staf IT preset", PRESET_IT_STAFF],
        ["Admin IT preset", PRESET_IT_ADMIN],
        ["all three presets", [...PRESET_REQUESTER, ...PRESET_IT_STAFF, ...PRESET_IT_ADMIN]],
        ["only activity-log:read", [PERMISSIONS.ticketing.activityLogRead]],
    ])("shows no greeting entry for %s (AC1)", (_name, keys) => {
        const { result } = setup(user([...keys]));
        expect(urlsOf(result)).not.toContain("/");
    });

    it("puts Dasbor IT first for the Admin IT preset and keeps Penugasan Tiket (AC2)", () => {
        const { result } = setup(user([...PRESET_IT_ADMIN]));
        expect(urlsOf(result).slice(0, 2)).toEqual(["/ticket/dashboard", "/ticket/assignment"]);
    });

    it("shows Dasbor IT first to an is_system account without explicit keys (AC4)", () => {
        const { result } = setup(user([], { is_system: true }));
        expect(urlsOf(result)[0]).toBe("/ticket/dashboard");
    });

    it("shows no greeting entry in the sidebar or the menu search for an is_system account (AC1)", () => {
        const { result } = setup(user([], { is_system: true }));
        const titles = result.current.sidebarGroups.flatMap(group => leaves(group.items)).map(item => item.title);
        const catalog = buildNavigationCatalog(result.current.sidebarGroups, []);
        expect(urlsOf(result)).not.toContain("/");
        expect(titles).not.toContain("Dashboard");
        expect(catalog.map(entry => entry.item.url)).not.toContain("/");
        expect(catalog.filter(entry => entry.title === "Dasbor IT")).toHaveLength(1);
    });

    it.each([
        ["Pemohon preset", PRESET_REQUESTER],
        ["Staf IT preset", PRESET_IT_STAFF],
    ])("hides Dasbor IT in the sidebar and the menu search for the %s (AC13)", (_name, keys) => {
        const { result } = setup(user([...keys]));
        expect(urlsOf(result)).not.toContain("/ticket/dashboard");
        expect(buildNavigationCatalog(result.current.sidebarGroups, []).map(entry => entry.item.url)).not.toContain("/ticket/dashboard");
    });
});
