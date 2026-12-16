/** @vitest-environment jsdom */
import type { ReactNode } from "react";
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
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { ResponseOutletDetailDTO, ResponseOutletListDTO } from "@ticketing/shared/outlet/outlet.schema";
import { currentUserAtom } from "@/features/auth/auth.store";
import { makeSession } from "@/test/auth/session.fixture";
import { PERMISSIONS } from "@/shared/permissions";

// The detail page reads its outlet through a hook; the router stays real so `Link` keeps the
// app preload behavior. Only `useParams` is fixed: the test route id is not the app route id.
const detailState = {
    data: {
        slug: "outlet-satu",
        code: "OUT-001",
        name: "Outlet Satu",
        type: "RETAIL",
        phone: "021-555",
        address: "Jl. Mall No. 1, Jakarta",
        latitude: -6.2,
        longitude: 106.8,
        created_at: new Date("2026-10-01T03:00:00.000Z"),
        updated_at: new Date("2026-11-01T03:00:00.000Z"),
        suppliers: [{ slug: "gudang-jakarta", name: "Gudang Jakarta", priority: 1 }],
    } satisfies ResponseOutletDetailDTO,
    error: null,
    isError: false,
    isLoading: false,
    isFetching: false,
    refetch: vi.fn(),
};

vi.mock("@/features/outlet/use.outlet", () => ({
    useOutletAccess: () => "allowed",
    useOutletDetail: () => detailState,
}));
vi.mock("@tanstack/react-router", async (importOriginal) => {
    const actual = await importOriginal<typeof import("@tanstack/react-router")>();
    return { ...actual, useParams: () => ({ code: "OUT-001" }) };
});

import { OutletDetailPage } from "@/features/outlet/components/detail";
import { OutletTable } from "@/features/outlet/components/outlet-table";

const targetLoader = vi.fn();

// A real router with the app preload setting (router.tsx: `intent`) and a loader on each target
// route. A preload or a click would call the loader, like the real detail route.
function renderInRouter(page: ReactNode) {
    const store = createStore();
    store.set(
        currentUserAtom,
        makeSession({ permissions: [PERMISSIONS.ticketing.outletRead, PERMISSIONS.ticketing.warehouseRead], is_system: false }),
    );
    const rootRoute = createRootRoute({ component: Outlet });
    const startRoute = createRoute({ getParentRoute: () => rootRoute, path: "/start", component: () => page });
    const outletRoute = createRoute({
        getParentRoute: () => rootRoute,
        path: "/outlet/$code",
        loader: () => targetLoader("outlet"),
        component: () => <p>Outlet</p>,
    });
    const warehouseRoute = createRoute({
        getParentRoute: () => rootRoute,
        path: "/warehouse/$slug",
        loader: () => targetLoader("warehouse"),
        component: () => <p>Gudang</p>,
    });
    const listRoute = createRoute({ getParentRoute: () => rootRoute, path: "/outlet", component: () => <p>Daftar</p> });
    const router = createRouter({
        routeTree: rootRoute.addChildren([startRoute, outletRoute, warehouseRoute, listRoute]),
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

async function pointAt(link: HTMLElement) {
    fireEvent.mouseEnter(link);
    fireEvent.focus(link);
    fireEvent.touchStart(link);
    await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 100));
    });
}

beforeAll(() => {
    // jsdom has no ResizeObserver or scrollIntoView; the table virtualizer and Radix need them.
    globalThis.ResizeObserver ??= class {
        observe() {}
        unobserve() {}
        disconnect() {}
    };
    Element.prototype.scrollIntoView ??= () => {};
});

afterEach(() => {
    vi.clearAllMocks();
});

const LIST: ResponseOutletListDTO = {
    items: [
        {
            slug: "outlet-satu",
            code: "OUT-001",
            name: "Outlet Satu",
            type: "RETAIL",
            phone: "021-555",
            updated_at: new Date("2026-11-01T03:00:00.000Z"),
            suppliers: [],
        },
    ],
    total: 1,
    page: 1,
    take: 25,
    query: { page: 1, take: 25, sortBy: "updated_at", sortOrder: "desc" },
};

describe("Outlet links do not preload the target detail (FS07, API4)", () => {
    it("sends no detail read when the user points at the Kode link of a list row", async () => {
        const view = renderInRouter(
            <OutletTable
                data={LIST}
                sort={{ sortBy: "updated_at", sortOrder: "desc" }}
                onSort={vi.fn()}
                onPageChange={vi.fn()}
                onPageSizeChange={vi.fn()}
            />,
        );
        await pointAt(await screen.findByRole("link", { name: "OUT-001" }));

        expect(targetLoader).not.toHaveBeenCalled();
        view.unmount();
    });

    it("sends no detail read when the user points at a supplier link of the outlet detail", async () => {
        const view = renderInRouter(<OutletDetailPage />);
        await pointAt(await screen.findByRole("link", { name: "Gudang Jakarta" }));

        expect(targetLoader).not.toHaveBeenCalled();
        view.unmount();
    });
});
