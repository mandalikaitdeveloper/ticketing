import { createFileRoute } from "@tanstack/react-router";
import { QueryTicketWorklistSchema, type QueryTicketWorklistDTO } from "@ticketing/shared/ticket/work/work.schema";
import { TableSkeleton } from "@/components/ui/usage/table.skeleton";
import { requirePermission } from "@/features/auth/require-permission";
import { TicketWorklistPage } from "@/features/ticket/work/components/worklist";
import { workQueries } from "@/features/ticket/work/work.queries";
import { isAuthError } from "@/lib/list-page";
import { pageHead } from "@/lib/page-head";
import { searchOrDefaults } from "@/lib/route-input";
import { PERMISSIONS } from "@/shared/permissions";

export const Route = createFileRoute("/(application)/ticket/worklist")({
    beforeLoad: ({ context }) => requirePermission(context.store, PERMISSIONS.ticketing.ticketReadAssigned),
    validateSearch: (search): QueryTicketWorklistDTO => searchOrDefaults(QueryTicketWorklistSchema, search),
    loaderDeps: ({ search }): QueryTicketWorklistDTO => searchOrDefaults(QueryTicketWorklistSchema, search),
    loader: async ({ context, deps }): Promise<void> => {
        try {
            await context.queryClient.query({ ...workQueries.list(deps), staleTime: "static" });
        } catch (error) {
            if (isAuthError(error)) throw error;
        }
    },
    pendingComponent: TableSkeleton,
    head: ({ match }) => pageHead("Antrean Saya", match.context),
    component: TicketWorklistPage,
});
