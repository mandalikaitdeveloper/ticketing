import { createFileRoute } from "@tanstack/react-router";
import { Skeleton } from "@/components/ui/skeleton";
import { requireRole } from "@/features/auth/require-role";
import { TargetDefaultPage } from "@/features/ticket/target-default/components";
import { targetDefaultQueries } from "@/features/ticket/target-default/target-default.queries";
import { isAuthError } from "@/lib/list-page";
import { PERMISSIONS } from "@/shared/permissions";

export const Route = createFileRoute("/(application)/ticket/target-default/")({
    beforeLoad: ({ context }) => requireRole(context.store, "it_admin", PERMISSIONS.ticketing.roleItAdmin),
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
