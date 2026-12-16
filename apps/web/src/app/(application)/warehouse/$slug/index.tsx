import { createFileRoute } from "@tanstack/react-router";
import { WarehouseDetailPage } from "@/features/warehouse/components/detail";
import { WarehouseDetailRouteError } from "@/features/warehouse/components/route-error";
import { WarehouseDetailSkeleton } from "@/features/warehouse/components/skeleton";
import { requireWarehouseRead } from "@/features/warehouse/warehouse.guard";
import { warehouseQueries } from "@/features/warehouse/warehouse.queries";

export const Route = createFileRoute("/(application)/warehouse/$slug/")({
    beforeLoad: ({ context }) => requireWarehouseRead(context.store),
    loader: ({ context, params }) => context.queryClient.query({ ...warehouseQueries.detail(params.slug), staleTime: "static" }),
    pendingComponent: () => <WarehouseDetailSkeleton />,
    errorComponent: WarehouseDetailRouteError,
    component: WarehouseDetailPage,
});
