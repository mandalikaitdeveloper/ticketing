/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PRESET_IT_ADMIN, PRESET_IT_STAFF, PRESET_REQUESTER } from "@ticketing/shared/rbac/permission-presets";
import { Route } from "@/app/(application)/index";
import { meQueries } from "@/features/me/me.queries";
import { PERMISSIONS } from "@/shared/permissions";
import { makeSession } from "@/test/auth/session.fixture";

const K = PERMISSIONS.ticketing;
const navigate = vi.hoisted(() => vi.fn());
vi.mock("@tanstack/react-router", async (importOriginal) => ({
    ...await importOriginal<typeof import("@tanstack/react-router")>(),
    Navigate: (options: unknown) => { navigate(options); return null; },
}));
afterEach(() => { cleanup(); navigate.mockClear(); });

function renderHome(session: ReturnType<typeof makeSession> | null) {
    const client = new QueryClient();
    if (session) client.setQueryData(meQueries.session().queryKey, session);
    const Home = Route.options.component!;
    render(createElement(QueryClientProvider, { client, children: createElement(Home) }));
}

// docs/modules/dashboard/README.md → BR1–BR5: `/` renders no greeting and replaces itself with the first match.
describe("Ticketing home", () => {
    it("sends the Admin IT preset to Dasbor IT, before Penugasan tiket (AC2)", () => {
        renderHome(makeSession({ permissions: [...PRESET_IT_ADMIN] }));
        expect(navigate).toHaveBeenCalledExactlyOnceWith({ to: "/ticket/dashboard", replace: true });
        expect(screen.queryByRole("heading", { name: "Dashboard" })).toBeNull();
    });

    it("sends an is_system account without a key to Dasbor IT (AC4)", () => {
        renderHome(makeSession({ is_system: true }));
        expect(navigate).toHaveBeenCalledExactlyOnceWith({ to: "/ticket/dashboard", replace: true });
    });

    it("renders no greeting page at / for a system account (AC1)", () => {
        renderHome(makeSession({ is_system: true }));
        expect(screen.queryByRole("heading", { name: "Dashboard" })).toBeNull();
        expect(screen.queryByText(/Selamat datang/)).toBeNull();
    });

    it("sends ticket:read-all without the dashboard key to Penugasan tiket with its defaults (AC5)", () => {
        renderHome(makeSession({ permissions: [K.ticketReadOwn, K.ticketReadAssigned, K.ticketReadAll] }));
        expect(navigate).toHaveBeenCalledExactlyOnceWith({
            to: "/ticket/assignment", replace: true, search: { view: "unassigned", page: 1, take: 20 },
        });
    });

    it.each([
        ["Staf IT", [...PRESET_IT_STAFF]],
        ["Staf IT with the Pemohon preset", [...PRESET_IT_STAFF, ...PRESET_REQUESTER]],
    ])("sends %s to Antrean saya with its default search (AC6)", (_label, permissions) => {
        renderHome(makeSession({ permissions }));
        expect(navigate).toHaveBeenCalledExactlyOnceWith({
            to: "/ticket/worklist", replace: true, search: { tab: "active", page: 1, take: 20 },
        });
    });

    it("sends the Pemohon preset to Tiket saya (AC7)", () => {
        renderHome(makeSession({ permissions: [...PRESET_REQUESTER] }));
        expect(navigate).toHaveBeenCalledExactlyOnceWith({ to: "/ticket", replace: true });
    });

    it("sends only activity log read to Log Aktivitas, the first visible destination (AC8)", () => {
        renderHome(makeSession({ permissions: [K.activityLogRead] }));
        expect(navigate).toHaveBeenCalledExactlyOnceWith({ to: "/activity-log", replace: true });
    });

    it("sends only notification read to Profil, because no sidebar link is visible (AC9)", () => {
        renderHome(makeSession({ permissions: [K.notificationRead] }));
        expect(navigate).toHaveBeenCalledExactlyOnceWith({ to: "/me", replace: true });
    });

    it("renders nothing and does not navigate for a regular account without keys (AC10)", () => {
        renderHome(makeSession({ permissions: [] }));
        expect(navigate).not.toHaveBeenCalled();
        expect(screen.queryByRole("status", { name: "Memuat" })).toBeNull();
    });

    it("shows a loading state, without a redirect, while /me is not loaded (AC11)", () => {
        renderHome(null);
        expect(navigate).not.toHaveBeenCalled();
        expect(screen.getByRole("status", { name: "Memuat" })).toBeTruthy();
    });
});
