// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PERMISSIONS } from "@/shared/permissions";
import { makeSession } from "@/test/auth/session.fixture";

globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };

const { held } = vi.hoisted(() => ({ held: { keys: [] as string[] } }));
vi.mock("@/features/ticket/notification/notification.service", () => ({
    list: vi.fn().mockResolvedValue({ items: [], unseen_count: 0 }), markSeen: vi.fn(), markRead: vi.fn(),
}));
vi.mock("@tanstack/react-router", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@tanstack/react-router")>()),
    useRouterState: ({ select }: { select: (router: { location: { pathname: string; search: object }; status: string }) => unknown }) =>
        select({ location: { pathname: "/", search: {} }, status: "idle" }),
    useNavigate: () => vi.fn(),
}));
vi.mock("@/features/auth/use.auth", () => ({
    useAuthQuery: () => ({ user: null }),
    useActionAuth: () => ({ logout: { mutate: vi.fn(), isPending: false } }),
}));
vi.mock("@/features/auth/use.permissions", () => ({
    usePermissions: () => ({ hasAny: (keys: string[]) => keys.some((k) => held.keys.includes(k)) }),
}));
vi.mock("@/features/me/use.me", () => ({ useMe: () => ({ data: makeSession({ erp_web_url: "https://erp.example" }) }) }));

import { Topbar } from "@/components/layout/topbar";

function renderTopbar() {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return render(<QueryClientProvider client={qc}><Topbar /></QueryClientProvider>);
}

beforeEach(() => { held.keys = []; });

describe("Topbar bell", () => {
    it("shows the bell left of the account menu for a holder of notificationRead", () => {
        held.keys = [PERMISSIONS.ticketing.notificationRead];
        renderTopbar();

        const bell = screen.getByRole("button", { name: "Notifikasi" });
        const account = screen.getByRole("button", { name: "Akun" });
        expect(bell.compareDocumentPosition(account) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    it("shows no bell without the key", () => {
        renderTopbar();

        expect(screen.queryByRole("button", { name: /^Notifikasi/ })).toBeNull();
    });
});
