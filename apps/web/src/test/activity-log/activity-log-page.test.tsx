/** @vitest-environment jsdom */
import { afterEach, describe, expect, test, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { Provider, createStore } from "jotai";
import type { ResponseActivityLogDTO } from "@ticketing/shared/activity-log/activity-log.schema";
import { currentUserAtom } from "@/features/auth/auth.store";
import { makeSession } from "@/test/auth/session.fixture";

const row: ResponseActivityLogDTO = {
    id: 1,
    email: "mika@example.test",
    activity: "LOGIN",
    description: "Masuk lewat SSO",
    created_at: new Date("2026-12-16T02:00:00Z"),
};

// FQ03: a page test mocks the feature hook module, the boundary below the component.
const mocks = vi.hoisted(() => ({
    useActivityLogs: vi.fn(),
}));
vi.mock("@/features/activity-log/use.activity-log", () => ({
    useActivityLogTableState: () => ({
        filters: {},
        queryParams: { page: 1, take: 20 },
        setFilters: vi.fn(),
        setSearch: vi.fn(),
        setEmail: vi.fn(),
        resetFilters: vi.fn(),
        setPage: vi.fn(),
        setPageSize: vi.fn(),
    }),
    useActivityLogs: mocks.useActivityLogs,
    useActionCleanActivityLogs: () => ({ mutate: vi.fn(), mutateAsync: vi.fn(), reset: vi.fn(), isPending: false, data: undefined }),
    useCleanStatus: () => ({ data: undefined }),
}));

import { ActivityLogPage } from "@/features/activity-log/components";

function renderPage(permissions: string[]) {
    const store = createStore();
    store.set(currentUserAtom, makeSession({ permissions }));
    return render(<Provider store={store}><ActivityLogPage /></Provider>);
}

afterEach(() => {
    vi.clearAllMocks();
});

describe("ActivityLogPage", () => {
    test("a reader sees the title and the log rows, and no clean action", async () => {
        mocks.useActivityLogs.mockReturnValue({ data: { items: [row], total: 1 }, isLoading: false });

        renderPage(["ticketing:activity-log:read"]);

        expect(screen.getByRole("heading", { level: 1, name: "Log Aktivitas" })).toBeTruthy();
        expect(await screen.findByText("Masuk lewat SSO")).toBeTruthy();
        expect(screen.getByText("mika@example.test")).toBeTruthy();
        expect(screen.queryByRole("button", { name: /Bersihkan/ })).toBeNull();
    });

    test("a session with the clean key sees the clean action", () => {
        mocks.useActivityLogs.mockReturnValue({ data: { items: [row], total: 1 }, isLoading: false });

        renderPage(["ticketing:activity-log:read", "ticketing:activity-log:clean"]);

        expect(screen.getByRole("button", { name: /Bersihkan/ })).toBeTruthy();
    });

    test("while the list loads, the page shows the skeleton instead of the table", () => {
        mocks.useActivityLogs.mockReturnValue({ data: { items: [row], total: 1 }, isLoading: true });

        renderPage(["ticketing:activity-log:read"]);

        expect(screen.getByRole("heading", { level: 1, name: "Log Aktivitas" })).toBeTruthy();
        expect(screen.queryByText("Masuk lewat SSO")).toBeNull();
    });
});
