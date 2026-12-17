import { brand } from "@/lib/brand";

/** `head` option of a page route: the tab title is "<brand> — <page name>" (Indonesian page name). */
export function pageHead(name: string): { meta: [{ title: string }] } {
    return { meta: [{ title: `${brand.name} — ${name}` }] };
}
