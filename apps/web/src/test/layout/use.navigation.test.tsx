// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { Provider, createStore } from "jotai";
import type { PropsWithChildren } from "react";
import { describe, expect, it } from "vitest";
import { useNavigation } from "@/components/layout/use.navigation";
import type { SidebarItemConfig } from "@/components/layout/sidebar.config";
import { currentUserAtom } from "@/features/auth/auth.store";
import type { ResponseMeSessionDTO } from "@ticketing/shared/me/me.schema";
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

describe("shared navigation visibility", () => {
    it("keeps the own-account link and shows only Dashboard without permissions", () => {
        const { result } = setup(user([]));
        expect(result.current.accountItems.map(item => item.url)).toEqual(["/me"]);
        expect(result.current.sidebarGroups.flatMap(group => leaves(group.items)).map(item => item.url)).toEqual(["/"]);
    });

    it("updates visible menus after permission changes", () => {
        const { result, store } = setup(user([]));
        act(() => store.set(currentUserAtom, user([PERMISSIONS.ticketing.activityLogRead, PERMISSIONS.ticketing.integrationRead])));
        expect(result.current.sidebarGroups.flatMap(group => leaves(group.items)).map(item => item.url))
            .toEqual(["/", "/integration-client", "/activity-log"]);
        act(() => store.set(currentUserAtom, user([])));
        expect(result.current.sidebarGroups.flatMap(group => leaves(group.items)).map(item => item.url)).toEqual(["/"]);
    });

    it("shows every non-actor destination to an is_system account, and no actor destination (BR8)", () => {
        const { result } = setup(user([], { is_system: true }));
        // Tiket Saya needs ticket:read-own, an actor key: the system account never gets it.
        expect(result.current.sidebarGroups.flatMap(group => leaves(group.items)).map(item => item.url))
            .toEqual([
                "/", "/ticket/assignment", "/it-calendar", "/ticket/dashboard", "/integration-client", "/activity-log",
                "/department", "/ticket/target-default", "/holiday", "/category",
            ]);
    });

    it("gives the wildcard string no bypass", () => {
        const { result } = setup(user(["*"]));
        expect(result.current.sidebarGroups.flatMap(group => leaves(group.items)).map(item => item.url)).toEqual(["/"]);
    });
});
