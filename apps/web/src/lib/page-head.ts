import { brand } from "@/lib/brand";

export const ACCESS_DENIED_TITLE = "Akses Ditolak";

/**
 * `head` option of a page route: the tab title is "<brand> — <page name>" (Indonesian page name).
 * A person with a session and no Ticketing key sees the Akses Ditolak page instead of the route, so the tab
 * names that page. The shell sets `accessDenied` in the route context (`(application)/route.tsx`).
 */
export function pageHead(name: string, context?: { accessDenied?: boolean }): { meta: [{ title: string }] } {
    return { meta: [{ title: `${brand.name} — ${context?.accessDenied ? ACCESS_DENIED_TITLE : name}` }] };
}
