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
        expect(urlsOf(result)).toEqual(["/", "/integration-client", "/activity-log"]);
        act(() => store.set(currentUserAtom, user([])));
        expect(urlsOf(result)).toEqual([]);
    });

    it("shows every non-actor destination to an is_system account, and no actor destination (BR8)", () => {
        const { result } = setup(user([], { is_system: true }));
        // Tiket Saya needs ticket:read-own, an actor key: the system account never gets it.
        expect(urlsOf(result)).toEqual([
            "/", "/ticket/assignment", "/it-calendar", "/ticket/dashboard", "/integration-client", "/activity-log",
            "/department", "/ticket/target-default", "/holiday", "/category",
        ]);
    });

    it("gives the wildcard string no bypass", () => {
        const { result } = setup(user(["*"]));
        expect(urlsOf(result)).toEqual([]);
    });
});

describe("AC24: the entry Dashboard shows only when the home page is the greeting page (BR12, D4)", () => {
    it.each([
        ["Pemohon preset", PRESET_REQUESTER],
        ["Staf IT preset", PRESET_IT_STAFF],
        ["Admin IT preset", PRESET_IT_ADMIN],
        ["Pemohon and Staf IT", [...PRESET_REQUESTER, ...PRESET_IT_STAFF]],
        ["Staf IT and Admin IT", [...PRESET_IT_STAFF, ...PRESET_IT_ADMIN]],
        ["Pemohon and Admin IT", [...PRESET_REQUESTER, ...PRESET_IT_ADMIN]],
        ["all three presets", [...PRESET_REQUESTER, ...PRESET_IT_STAFF, ...PRESET_IT_ADMIN]],
        ["only ticket:read-own", [PERMISSIONS.ticketing.ticketReadOwn]],
    ])("hides Dashboard for %s", (_name, keys) => {
        const { result } = setup(user([...keys]));
        expect(urlsOf(result)).not.toContain("/");
    });

    it("shows Dashboard for a person who holds only a foundation key", () => {
        const { result } = setup(user([PERMISSIONS.ticketing.activityLogRead]));
        expect(urlsOf(result)).toEqual(["/", "/activity-log"]);
    });

    it("shows Dashboard for an is_system account without a ticket key, though the bypass adds ticket:read-all", () => {
        const { result } = setup(user([], { is_system: true }));
        expect(urlsOf(result)[0]).toBe("/");
    });

    it("hides Dashboard for an is_system account that holds a ticket read key", () => {
        const { result } = setup(user([PERMISSIONS.ticketing.ticketReadOwn], { is_system: true }));
        expect(urlsOf(result)).not.toContain("/");
    });

    it("keeps the menu search in step: the catalog lists / only when the entry shows", () => {
        const hidden = setup(user([...PRESET_IT_ADMIN])).result;
        expect(buildNavigationCatalog(hidden.current.sidebarGroups, []).map(entry => entry.item.url)).not.toContain("/");
        const shown = setup(user([PERMISSIONS.ticketing.activityLogRead])).result;
        expect(buildNavigationCatalog(shown.current.sidebarGroups, []).map(entry => entry.item.url)).toContain("/");
    });
});
