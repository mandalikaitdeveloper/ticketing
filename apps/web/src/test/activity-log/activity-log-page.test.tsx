/** @vitest-environment jsdom */
import { afterEach, describe, expect, test, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { Provider, createStore } from "jotai";
import type { ResponseActivityLogDTO } from "@ticketing/shared/activity-log/activity-log.schema";
import { currentUserAtom } from "@/features/auth/auth.store";
import { stubTableContainerWidth } from "@/test/components/table/table-container.fixture";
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
    vi.unstubAllGlobals();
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


describe("ActivityLogPage responsive columns", () => {
    function renderAtWidth(width: number) {
        stubTableContainerWidth(width);
        mocks.useActivityLogs.mockReturnValue({ data: { items: [row], total: 1 }, isLoading: false });
        renderPage(["ticketing:activity-log:read"]);
        return screen.getByRole("table");
    }

    test("shows only Waktu and Deskripsi above the pop-in line in a narrow table", () => {
        const table = renderAtWidth(600);
        expect([...table.querySelectorAll("thead th")].map((cell) => cell.textContent)).toEqual(["Waktu", "Deskripsi"]);
        expect([...table.querySelectorAll("dl dt")].map((label) => label.textContent)).toEqual(["Aktivitas", "Email"]);
    });

    test("shows Aktivitas and Email in the pop-in line at a 668 px container (AC3, D4)", () => {
        const table = renderAtWidth(668);

        expect([...table.querySelectorAll("thead th")].map((cell) => cell.textContent)).toEqual(["Waktu", "Deskripsi"]);
        expect([...table.querySelectorAll("tr[data-pop-in-row] dl dt")].map((label) => label.textContent))
            .toEqual(["Aktivitas", "Email"]);
    });

    test("aligns Waktu to the right with tabular figures", () => {
        const table = renderAtWidth(600);
        expect(table.querySelector('th[data-column-id="created_at"] .justify-end')).toBeTruthy();
        expect(table.querySelector('td[data-column-id="created_at"].text-right.tabular-nums')).toBeTruthy();
    });

    test("lets Deskripsi wrap", () => {
        const table = renderAtWidth(600);
        expect(table.querySelector('td[data-column-id="description"].whitespace-normal')).toBeTruthy();
    });

    test("shows every column in the header in a wide table", () => {
        const table = renderAtWidth(1200);
        expect([...table.querySelectorAll("thead th")].map((cell) => cell.textContent))
            .toEqual(["Waktu", "Aktivitas", "Email", "Deskripsi"]);
        expect(table.querySelector("tr[data-pop-in-row]")).toBeNull();
    });
});
