/** @vitest-environment jsdom */
import { act, fireEvent, render, screen } from "@testing-library/react";
import {
    Outlet,
    RouterProvider,
    createMemoryHistory,
    createRootRoute,
    createRoute,
    createRouter,
} from "@tanstack/react-router";
import { Provider, createStore } from "jotai";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ResponseWarehouseDetailDTO } from "@ticketing/shared/warehouse/warehouse.schema";
import { currentUserAtom } from "@/features/auth/auth.store";
import { makeSession } from "@/test/auth/session.fixture";
import { PERMISSIONS } from "@/shared/permissions";

// The detail page reads its warehouse through a hook; the router stays real so `Link` keeps the
// app preload behavior. Only `useParams` is fixed: the test route id is not the app route id.
const detailState = {
    data: {
        slug: "gudang-jakarta",
        name: "Gudang Jakarta",
        type: ["FINISH_GOODS"],
        stock_role: "QC_INCOMING",
        address: "Jl. Industri No. 1, Jakarta",
        latitude: -6.2,
        longitude: 106.8,
        created_at: new Date("2026-10-01T03:00:00.000Z"),
        updated_at: new Date("2026-11-01T03:00:00.000Z"),
        outlets: [{ slug: "alfa", code: "OUT-A", name: "Alfa", type: "RETAIL", priority: 1 }],
    } satisfies ResponseWarehouseDetailDTO,
    error: null,
    isError: false,
    isLoading: false,
    isFetching: false,
    refetch: vi.fn(),
};

vi.mock("@/features/warehouse/use.warehouse", () => ({
    useWarehouseAccess: () => "allowed",
    useWarehouseDetail: () => detailState,
}));
vi.mock("@tanstack/react-router", async (importOriginal) => {
    const actual = await importOriginal<typeof import("@tanstack/react-router")>();
    return { ...actual, useParams: () => ({ slug: "gudang-jakarta" }) };
});

import { WarehouseDetailPage } from "@/features/warehouse/components/detail";

const outletLoader = vi.fn();

// A real router with the app preload setting (router.tsx: `intent`) and a loader on the Outlet
// detail route. A preload or a click would call it, like the real route.
function renderDetail() {
    const store = createStore();
    store.set(
        currentUserAtom,
        makeSession({ permissions: [PERMISSIONS.ticketing.warehouseRead, PERMISSIONS.ticketing.outletRead], is_system: false }),
    );
    const rootRoute = createRootRoute({ component: Outlet });
    const startRoute = createRoute({
        getParentRoute: () => rootRoute,
        path: "/start",
        component: () => <WarehouseDetailPage />,
    });
    const outletRoute = createRoute({
        getParentRoute: () => rootRoute,
        path: "/outlet/$code",
        loader: () => outletLoader(),
        component: () => <p>Outlet</p>,
    });
    const listRoute = createRoute({
        getParentRoute: () => rootRoute,
        path: "/warehouse",
        component: () => <p>Daftar</p>,
    });
    const router = createRouter({
        routeTree: rootRoute.addChildren([startRoute, outletRoute, listRoute]),
        history: createMemoryHistory({ initialEntries: ["/start"] }),
        defaultPreload: "intent",
        defaultPreloadDelay: 0,
        defaultPreloadStaleTime: 0,
    });
    return render(
        <Provider store={store}>
            <RouterProvider router={router} />
        </Provider>,
    );
}

afterEach(() => {
    vi.clearAllMocks();
});

describe("WarehouseDetailPage outlet link", () => {
    it("sends no outlet detail read when the user points at an outlet name (FS07, API4)", async () => {
        const view = renderDetail();
        const link = await screen.findByRole("link", { name: "Alfa" });

        fireEvent.mouseEnter(link);
        fireEvent.focus(link);
        fireEvent.touchStart(link);
        await act(async () => {
            await new Promise((resolve) => setTimeout(resolve, 100));
        });

        expect(outletLoader).not.toHaveBeenCalled();
        view.unmount();
    });
});
