import { createFileRoute } from "@tanstack/react-router";
import { OutletDetailPage } from "@/features/outlet/components/detail";
import { OutletDetailRouteError } from "@/features/outlet/components/route-error";
import { OutletDetailSkeleton } from "@/features/outlet/components/skeleton";
import { requireOutletRead } from "@/features/outlet/outlet.guard";
import { outletQueries } from "@/features/outlet/outlet.queries";

export const Route = createFileRoute("/(application)/outlet/$code/")({
    beforeLoad: ({ context }) => requireOutletRead(context.store),
    loader: ({ context, params }) =>
        context.queryClient.query({ ...outletQueries.detail(params.code), staleTime: "static" }),
    pendingComponent: () => <OutletDetailSkeleton />,
    errorComponent: OutletDetailRouteError,
    component: OutletDetailPage,
});
