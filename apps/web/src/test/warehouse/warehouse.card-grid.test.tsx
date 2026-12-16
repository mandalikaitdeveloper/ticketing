/** @vitest-environment jsdom */
import { act, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
    Outlet,
    RouterProvider,
    createMemoryHistory,
    createRootRoute,
    createRoute,
    createRouter,
} from "@tanstack/react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ResponseWarehouseDTO } from "@ticketing/shared/warehouse/warehouse.schema";

vi.mock("@/features/warehouse/warehouse.service", () => ({
    list: vi.fn(),
    detail: vi.fn(),
}));

import * as warehouseService from "@/features/warehouse/warehouse.service";
import { warehouseQueries } from "@/features/warehouse/warehouse.queries";
import { WarehouseCardGrid } from "@/features/warehouse/components/warehouse-card-grid";

const detailMock = vi.mocked(warehouseService.detail);

const ITEMS: ResponseWarehouseDTO[] = [
    {
        slug: "gudang-jakarta",
        name: "Gudang Jakarta",
        type: ["FINISH_GOODS"],
        address: "Jl. Industri No. 1, Jakarta",
        latitude: -6.2,
        longitude: 106.8,
        updated_at: new Date("2026-11-01T03:00:00.000Z"),
    },
];

// A real router with the app preload setting (router.tsx: `intent`) and a detail loader that
// reads through the query factory, like the real route.
function renderGrid() {
    const queryClient = new QueryClient();
    const rootRoute = createRootRoute({ component: Outlet });
    const listRoute = createRoute({
        getParentRoute: () => rootRoute,
        path: "/warehouse",
        component: () => <WarehouseCardGrid items={ITEMS} />,
    });
    const detailRoute = createRoute({
        getParentRoute: () => rootRoute,
        path: "/warehouse/$slug",
        loader: ({ params }) => queryClient.query(warehouseQueries.detail(params.slug)),
        component: () => <p>Detail</p>,
    });
    const router = createRouter({
        routeTree: rootRoute.addChildren([listRoute, detailRoute]),
        history: createMemoryHistory({ initialEntries: ["/warehouse"] }),
        defaultPreload: "intent",
        defaultPreloadDelay: 0,
        defaultPreloadStaleTime: 0,
    });
    return render(
        <QueryClientProvider client={queryClient}>
            <RouterProvider router={router} />
        </QueryClientProvider>,
    );
}

afterEach(() => {
    vi.clearAllMocks();
});

describe("WarehouseCardGrid Detail link", () => {
    it("sends no detail read to the API when the user hovers or focuses a card (FS07, API4)", async () => {
        const view = renderGrid();
        const link = await screen.findByRole("link", { name: "Detail" });

        fireEvent.mouseEnter(link);
        fireEvent.focus(link);
        fireEvent.touchStart(link);
        await act(async () => {
            await new Promise((resolve) => setTimeout(resolve, 100));
        });

        expect(detailMock).not.toHaveBeenCalled();
        view.unmount();
    });
});
