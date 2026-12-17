/** @vitest-environment jsdom */
import { beforeEach, describe, expect, test, vi } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Provider, createStore } from "jotai";
import type { ReactNode } from "react";
import { ApiClientError } from "@/lib/api";
import { currentUserAtom } from "@/features/auth/auth.store";
import { makeSession } from "@/test/auth/session.fixture";

const entriesMock = vi.fn();
const itStaffMock = vi.fn();
vi.mock("@/features/it-calendar/it-calendar.service", () => ({
    entries: (...args: unknown[]) => entriesMock(...args),
    itStaff: (...args: unknown[]) => itStaffMock(...args),
}));

const navigateMock = vi.fn();
let searchMock: Record<string, unknown> = {};
vi.mock("@tanstack/react-router", async (importOriginal) => {
    const actual = await importOriginal<typeof import("@tanstack/react-router")>();
    return { ...actual, useNavigate: () => navigateMock, useSearch: () => searchMock };
});

import { useCalendarEntries, useCalendarItStaff, useCalendarState } from "@/features/it-calendar/use.it-calendar";

function setup(permissions: string[] = ["ticketing:calendar:read"]) {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const store = createStore();
    store.set(currentUserAtom, makeSession({ permissions }));
    const wrapper = ({ children }: { children: ReactNode }) => (
        <Provider store={store}>
            <QueryClientProvider client={qc}>{children}</QueryClientProvider>
        </Provider>
    );
    return { wrapper };
}

beforeEach(() => {
    entriesMock.mockReset();
    itStaffMock.mockReset();
});

describe("useCalendarEntries", () => {
    test("reads the window of the search and returns entries and holidays", async () => {
        entriesMock.mockResolvedValue({ entries: [], holidays: [{ date: "2027-01-01", name: "Tahun Baru" }] });
        const { wrapper } = setup();
        const { result } = renderHook(() => useCalendarEntries({ view: "week", date: "2027-01-13" }), { wrapper });
        await waitFor(() => expect(result.current.isLoading).toBe(false));
        expect(entriesMock).toHaveBeenCalledWith({ from: "2027-01-11", to: "2027-01-17" });
        expect(result.current.holidays).toEqual([{ date: "2027-01-01", name: "Tahun Baru" }]);
    });

    test("drops the type and mine filters that the keys do not allow before the read", async () => {
        entriesMock.mockResolvedValue({ entries: [], holidays: [] });
        const { wrapper } = setup(["ticketing:calendar:read", "ticketing:ticket:read-own"]);
        renderHook(() => useCalendarEntries({ view: "week", date: "2027-01-13", type: "incident", mine: true }), { wrapper });
        await waitFor(() => expect(entriesMock).toHaveBeenCalled());
        expect(entriesMock).toHaveBeenCalledWith({ from: "2027-01-11", to: "2027-01-17", mine: true });
    });

    test("keeps the type filter for a reader of assigned tickets and drops mine", async () => {
        entriesMock.mockResolvedValue({ entries: [], holidays: [] });
        const { wrapper } = setup(["ticketing:calendar:read", "ticketing:ticket:read-assigned"]);
        renderHook(() => useCalendarEntries({ view: "week", date: "2027-01-13", type: "incident", mine: true }), { wrapper });
        await waitFor(() => expect(entriesMock).toHaveBeenCalled());
        expect(entriesMock).toHaveBeenCalledWith({ from: "2027-01-11", to: "2027-01-17", type: "incident" });
    });

    test("a dropped forbidden filter leaves the allowed filters in the read", async () => {
        entriesMock.mockResolvedValue({ entries: [], holidays: [] });
        const { wrapper } = setup(["ticketing:calendar:read", "ticketing:ticket:read-own"]);
        const staff = "11111111-1111-4111-8111-111111111111";
        renderHook(() => useCalendarEntries({ view: "week", date: "2027-01-13", type: "incident", label: "done", staff_id: staff }), { wrapper });
        await waitFor(() => expect(entriesMock).toHaveBeenCalled());
        expect(entriesMock).toHaveBeenCalledWith({ from: "2027-01-11", to: "2027-01-17", label: "done", staff_id: staff });
    });

    test("exposes the error of a failed read", async () => {
        entriesMock.mockRejectedValue(new ApiClientError(500, "down"));
        const { wrapper } = setup();
        const { result } = renderHook(() => useCalendarEntries({ view: "week", date: "2027-01-13" }), { wrapper });
        await waitFor(() => expect(result.current.isError).toBe(true));
        expect(result.current.isTooMany).toBe(false);
    });

    test("keeps the code CALENDAR_TOO_MANY_ENTRIES of a 422 as its own state", async () => {
        entriesMock.mockRejectedValue(new ApiClientError(422, "Terlalu banyak", { code: "CALENDAR_TOO_MANY_ENTRIES" }));
        const { wrapper } = setup();
        const { result } = renderHook(() => useCalendarEntries({ view: "month", date: "2027-01-13" }), { wrapper });
        await waitFor(() => expect(result.current.isError).toBe(true));
        expect(result.current.isTooMany).toBe(true);
    });

    test("a 403 is an error, not the too-many state", async () => {
        entriesMock.mockRejectedValue(new ApiClientError(403, "Dilarang", { code: "CALENDAR_FILTER_FORBIDDEN" }));
        const { wrapper } = setup();
        const { result } = renderHook(() => useCalendarEntries({ view: "month", date: "2027-01-13" }), { wrapper });
        await waitFor(() => expect(result.current.isError).toBe(true));
        expect(result.current.isTooMany).toBe(false);
    });
});

describe("useCalendarState (AC36: each control writes the URL)", () => {
    const apply = (call: number, prev: Record<string, unknown>) => {
        const args = navigateMock.mock.calls[call]?.[0] as { search: (prev: Record<string, unknown>) => Record<string, unknown> };
        return args.search(prev);
    };

    beforeEach(() => {
        navigateMock.mockReset();
        searchMock = { view: "week", date: "2027-01-13" };
    });

    test("reads the validated search and the filter access of the keys", () => {
        searchMock = { view: "week", date: "2027-01-13", type: "incident", mine: true };
        const { wrapper } = setup(["ticketing:calendar:read", "ticketing:ticket:read-own"]);
        const { result } = renderHook(() => useCalendarState(), { wrapper });
        expect(result.current.access).toEqual({ type: false, mine: true });
        expect(result.current.search).toMatchObject({ view: "week", date: "2027-01-13", type: undefined, mine: true });
        expect(result.current.hasFilter).toBe(true);
    });

    test("setFilter, setDate, and setView merge into the previous search", () => {
        const { wrapper } = setup();
        const { result } = renderHook(() => useCalendarState(), { wrapper });
        result.current.setFilter({ label: "done" });
        result.current.setDate("2027-02-01");
        result.current.setView("month");
        expect(apply(0, { view: "week", staff_id: "s" })).toEqual({ view: "week", staff_id: "s", label: "done" });
        expect(apply(1, { view: "week" })).toEqual({ view: "week", date: "2027-02-01" });
        expect(apply(2, { date: "2027-01-13" })).toEqual({ date: "2027-01-13", view: "month" });
    });

    test("resetFilters clears staff_id, label, type, and mine and keeps view and date", () => {
        const { wrapper } = setup();
        const { result } = renderHook(() => useCalendarState(), { wrapper });
        result.current.resetFilters();
        const next = apply(0, { view: "week", date: "2027-01-13", staff_id: "s", label: "done", type: "incident", mine: true });
        expect(next).toMatchObject({ view: "week", date: "2027-01-13", staff_id: undefined, label: undefined, type: undefined, mine: undefined });
    });
});

describe("useCalendarItStaff", () => {
    test("returns the staff options", async () => {
        itStaffMock.mockResolvedValue({ items: [{ id: "11111111-1111-4111-8111-111111111111", name: "Dani" }] });
        const { wrapper } = setup();
        const { result } = renderHook(() => useCalendarItStaff(), { wrapper });
        await waitFor(() => expect(result.current.staff).toHaveLength(1));
        expect(result.current.staff?.[0]?.name).toBe("Dani");
    });
});
