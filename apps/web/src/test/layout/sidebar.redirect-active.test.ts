// @vitest-environment jsdom
// Guard for L060: every sidebar link opens a real route, and a link whose route redirects
// to another path stays the one active item at the redirect target.
import { createStore } from "jotai";
import { isRedirect } from "@tanstack/react-router";
import { describe, expect, it } from "vitest";
import { SIDEBAR_GROUPS, isSidebarLeafActive, type SidebarItemConfig } from "@/components/layout/sidebar.config";
import { currentUserAtom } from "@/features/auth/auth.store";
import { makeSession } from "@/test/auth/session.fixture";

type RouteModule = { Route: { options: { beforeLoad?: (context: never) => unknown } } };

const routeSources = import.meta.glob<string>("/src/app/**/*.tsx", { query: "?raw", import: "default", eager: true });
const routeModules = import.meta.glob<RouteModule>("/src/app/**/*.tsx");

function leaves(items: SidebarItemConfig[]): SidebarItemConfig[] {
    return items.flatMap((item) => (item.items ? leaves(item.items) : item.url ? [item] : []));
}

const sidebarLeaves = SIDEBAR_GROUPS.flatMap((group) => leaves(group.items));

function routeFile(url: string): string | undefined {
    const base = `/src/app/(application)${url === "/" ? "" : url}`;
    return [`${base}/index.tsx`, `${base}.tsx`].find((file) => file in routeSources);
}

function redirectTargets(source: string): string[] {
    return [...source.matchAll(/redirect\(\{[\s\S]*?\bto:\s*"([^"]+)"/g)].map((match) => match[1]);
}

const cases = sidebarLeaves.map((item) => [item.url ?? "", item] as const);

describe("sidebar links and their routes (L060)", () => {
    it.each(cases)("%s has a route file", (url) => {
        expect(routeFile(url)).toBeDefined();
    });

    it.each(cases)("%s declares activeOn for each redirect to another path", (url, item) => {
        const file = routeFile(url);
        const targets = redirectTargets(file ? routeSources[file] : "").filter((target) => target !== url);
        for (const target of targets) expect(item.activeOn?.path).toBe(target);
    });

    it.each(cases.filter(([, item]) => item.activeOn))("%s is the only active item after its redirect", async (url) => {
        const file = routeFile(url);
        if (!file) throw new Error(`No route file for ${url}`);
        const { Route } = await routeModules[file]();
        const store = createStore();
        store.set(currentUserAtom, makeSession({ is_system: true }));
        let target: { to: string; search: unknown } | undefined;
        try {
            // The sidebar link sends no search params.
            await Route.options.beforeLoad?.({ search: {}, context: { store } } as never);
        } catch (error) {
            if (!isRedirect(error)) throw error;
            target = { to: String(error.options.to), search: error.options.search };
        }
        if (!target) throw new Error(`${url} declares activeOn but did not redirect`);
        const active = sidebarLeaves.filter((leaf) => isSidebarLeafActive(leaf, target.to, target.search));
        expect(active.map((leaf) => leaf.url)).toEqual([url]);
    });
});
