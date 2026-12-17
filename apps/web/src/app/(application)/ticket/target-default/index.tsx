import { createFileRoute } from "@tanstack/react-router";
import { Skeleton } from "@/components/ui/skeleton";
import { requirePermission } from "@/features/auth/require-permission";
import { TargetDefaultPage } from "@/features/ticket/target-default/components";
import { targetDefaultQueries } from "@/features/ticket/target-default/target-default.queries";
import { isAuthError } from "@/lib/list-page";
import { pageHead } from "@/lib/page-head";
import { PERMISSIONS } from "@/shared/permissions";

export const Route = createFileRoute("/(application)/ticket/target-default/")({
    head: ({ match }) => pageHead("Target Bawaan", match.context),
    beforeLoad: ({ context }) => requirePermission(context.store, PERMISSIONS.ticketing.targetDefaultRead),
    loader: async ({ context }): Promise<void> => {
        try {
            await context.queryClient.query({ ...targetDefaultQueries.detail(), staleTime: "static" });
        } catch (error) {
            if (isAuthError(error)) throw error;
        }
    },
    pendingComponent: () => <Skeleton className="h-48 max-w-3xl" />,
    component: TargetDefaultPage,
});
