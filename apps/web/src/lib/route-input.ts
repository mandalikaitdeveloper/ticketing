import { notFound } from "@tanstack/react-router";
import type { z } from "zod";

/**
 * `validateSearch` for a list or detail route. A URL that a person typed or shared can carry a bad value
 * (`?page=0`, `?take=abc`, `?status=x`). Drop the keys that fail and use the schema defaults for them,
 * so the page still opens. The router never shows a validation error for a search param.
 */
export function searchOrDefaults<S extends z.ZodType>(schema: S, search: unknown): z.output<S> {
    const first = schema.safeParse(search);
    if (first.success) return first.data;
    const bad = new Set<string>();
    for (const issue of first.error.issues) {
        if (issue.code === "unrecognized_keys") issue.keys.forEach((key) => bad.add(key));
        else if (issue.path[0] !== undefined) bad.add(String(issue.path[0]));
    }
    const entries = typeof search === "object" && search !== null ? Object.entries(search) : [];
    const second = schema.safeParse(Object.fromEntries(entries.filter(([key]) => !bad.has(key))));
    return second.success ? second.data : schema.parse({});
}

/** `params.parse` for a detail route. A bad id (`abc`, `0`, `1e3`) is a page that does not exist: show the not-found state. */
export function paramsOrNotFound<S extends z.ZodType>(schema: S, params: unknown): z.output<S> {
    const result = schema.safeParse(params);
    if (!result.success) throw notFound();
    return result.data;
}
