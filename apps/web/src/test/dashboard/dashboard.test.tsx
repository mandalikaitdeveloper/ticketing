// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Route } from "@/app/(application)/index";
import { meQueries } from "@/features/me/me.queries";
import { makeSession } from "@/test/auth/session.fixture";

const mocks = vi.hoisted(() => ({
    apiFetch: vi.fn(),
    usePermissions: vi.fn(),
}));

vi.mock("@/lib/api", () => ({ apiFetch: mocks.apiFetch }));
vi.mock("@/lib/brand", () => ({ brand: { name: "Ticketing" } }));
vi.mock("@/features/auth/use.permissions", () => ({ usePermissions: mocks.usePermissions }));

function renderDashboard(session = makeSession({ role: "requester" })) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
    const Dashboard = Route.options.component!;
    client.setQueryData(meQueries.session().queryKey, session);
    render(
        <QueryClientProvider client={client}>
            <Dashboard />
        </QueryClientProvider>,
    );
    return client;
}

beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-11-17T09:00:00+07:00"));
});

afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.clearAllMocks();
});

describe("dashboard greeting (plan AC10)", () => {
    it("shows the label, the title, the brand, and today's date", () => {
        renderDashboard();

        expect(screen.getByText("Ringkasan")).toBeTruthy();
        expect(screen.getByRole("heading", { level: 1, name: "Dashboard" })).toBeTruthy();
        expect(screen.getByText("Selamat datang di Ticketing · per 17 November 2026")).toBeTruthy();
    });

    it("reuses the cached session and reads no permission", () => {
        const client = renderDashboard();

        expect(mocks.apiFetch).not.toHaveBeenCalled();
        expect(mocks.usePermissions).not.toHaveBeenCalled();
        expect(client.getQueryCache().getAll()).toHaveLength(1);
        expect(client.isFetching()).toBe(0);
    });

    it.each([
        ["requester", "Pemohon"], ["it_staff", "Staf IT"], ["it_admin", "Admin IT"],
    ] as const)("shows the %s role from the session", (role, label) => {
        renderDashboard(makeSession({ role }));
        expect(screen.getByText(`Anda masuk sebagai ${label}`)).toBeTruthy();
    });

    it("shows Admin IT for a system account without a role key", () => {
        renderDashboard(makeSession({ is_system: true }));
        expect(screen.getByText("Anda masuk sebagai Admin IT")).toBeTruthy();
    });
});
