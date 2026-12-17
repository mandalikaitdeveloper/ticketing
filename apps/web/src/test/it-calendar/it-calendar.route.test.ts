// @vitest-environment jsdom
import { describe, expect, test, vi } from "vitest";
import { createStore } from "jotai";
import { currentUserAtom } from "@/features/auth/auth.store";
import { makeSession } from "@/test/auth/session.fixture";

vi.mock("@/features/it-calendar/components/it-calendar-page", () => ({ ItCalendarPage: () => null }));

import { Route } from "@/app/(application)/it-calendar/index";
import { calendarFilterAccess, dropForbiddenFilters, parseCalendarSearch } from "@/features/it-calendar/it-calendar.schema";

const NOW = new Date("2027-01-13T03:00:00Z");
const STAFF = "11111111-1111-4111-8111-111111111111";

describe("parseCalendarSearch", () => {
    test("defaults to the month view and today in Asia/Jakarta", () => {
        expect(parseCalendarSearch({}, NOW)).toEqual({ view: "month", date: "2027-01-13", mine: undefined });
        expect(parseCalendarSearch({}, new Date("2027-01-12T18:00:00Z")).date).toBe("2027-01-13");
    });

    test("keeps a valid search and reads mine=true from the URL string", () => {
        const search = parseCalendarSearch({ view: "week", date: "2027-02-01", staff_id: STAFF, label: "done", type: "incident", mine: "true" }, NOW);
        expect(search).toEqual({ view: "week", date: "2027-02-01", staff_id: STAFF, label: "done", type: "incident", mine: true });
    });

    test("a bad value falls back to the default instead of breaking the page", () => {
        const search = parseCalendarSearch({ view: "year", date: "2027-13-40", staff_id: "x", label: "nope", type: "nope" }, NOW);
        expect(search).toEqual({ view: "month", date: "2027-01-13", mine: undefined });
    });

    test("mine=false is no filter", () => {
        expect(parseCalendarSearch({ mine: false }, NOW).mine).toBeUndefined();
    });
});

describe("filter access by key (AC25 to AC27)", () => {
    test("type needs read-assigned or read-all, mine needs read-own", () => {
        expect(calendarFilterAccess(["ticketing:ticket:read-own"])).toEqual({ type: false, mine: true });
        expect(calendarFilterAccess(["ticketing:ticket:read-assigned"])).toEqual({ type: true, mine: false });
        expect(calendarFilterAccess(["ticketing:ticket:read-all"])).toEqual({ type: true, mine: false });
        expect(calendarFilterAccess(["ticketing:calendar:read"])).toEqual({ type: false, mine: false });
    });

    test("a Requester URL with type drops it", () => {
        const search = parseCalendarSearch({ type: "incident", label: "done" }, NOW);
        expect(dropForbiddenFilters(search, ["ticketing:ticket:read-own"])).toMatchObject({ type: undefined, label: "done" });
    });

    test("an IT Staff URL with mine drops it", () => {
        const search = parseCalendarSearch({ mine: true, type: "incident" }, NOW);
        expect(dropForbiddenFilters(search, ["ticketing:ticket:read-assigned"])).toMatchObject({ mine: undefined, type: "incident" });
    });
});

describe("it-calendar route", () => {
    const options = Route.options;

    test("validateSearch fills the defaults", () => {
        const validate = options.validateSearch as (search: Record<string, unknown>) => { view: string; date: string };
        expect(validate({}).view).toBe("month");
        expect(validate({}).date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    });

    test("the guard lets calendar:read pass and redirects a person without it", () => {
        const beforeLoad = options.beforeLoad as (args: { context: { store: ReturnType<typeof createStore> } }) => void;
        const reader = createStore();
        reader.set(currentUserAtom, makeSession({ permissions: ["ticketing:calendar:read"] }));
        expect(() => beforeLoad({ context: { store: reader } })).not.toThrow();

        const noKey = createStore();
        noKey.set(currentUserAtom, makeSession({ permissions: ["ticketing:ticket:read-own"] }));
        expect(() => beforeLoad({ context: { store: noKey } })).toThrow();
    });

    test("the loader prefetches the entries and the IT staff options", async () => {
        const loader = options.loader as (args: unknown) => Promise<void>;
        const query = vi.fn().mockResolvedValue(undefined);
        const store = createStore();
        store.set(currentUserAtom, makeSession({ permissions: ["ticketing:calendar:read"] }));
        await loader({
            context: { queryClient: { query }, store },
            deps: { search: parseCalendarSearch({ view: "week", date: "2027-01-13", type: "incident" }, NOW) },
        });
        expect(query).toHaveBeenCalledTimes(2);
        const keys = query.mock.calls.map(([opts]) => (opts as { queryKey: unknown[] }).queryKey);
        expect(keys).toEqual([
            ["it-calendar", "entries", { from: "2027-01-11", to: "2027-01-17" }],
            ["it-calendar", "it-staff"],
        ]);
    });

    test("a failed prefetch does not fail the route", async () => {
        const loader = options.loader as (args: unknown) => Promise<void>;
        const query = vi.fn().mockRejectedValue(new Error("down"));
        const store = createStore();
        store.set(currentUserAtom, makeSession({ permissions: ["ticketing:calendar:read"] }));
        await expect(loader({ context: { queryClient: { query }, store }, deps: { search: parseCalendarSearch({}, NOW) } })).resolves.toBeUndefined();
    });
});
