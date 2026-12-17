import { createFileRoute } from "@tanstack/react-router";
import { QueryTicketAssignmentSchema, type QueryTicketAssignmentDTO } from "@ticketing/shared/ticket/ticket.schema";
import { TableSkeleton } from "@/components/ui/usage/table.skeleton";
import { requirePermission } from "@/features/auth/require-permission";
import { TicketAssignmentPage } from "@/features/ticket/components/queue";
import { ticketQueries } from "@/features/ticket/ticket.queries";
import { isAuthError } from "@/lib/list-page";
import { pageHead } from "@/lib/page-head";
import { searchOrDefaults } from "@/lib/route-input";
import { PERMISSIONS } from "@/shared/permissions";

export const Route = createFileRoute("/(application)/ticket/assignment")({
    beforeLoad: ({ context }) => requirePermission(context.store, PERMISSIONS.ticketing.ticketReadAll),
    validateSearch: (search): QueryTicketAssignmentDTO => searchOrDefaults(QueryTicketAssignmentSchema, search),
    loaderDeps: ({ search }): QueryTicketAssignmentDTO => searchOrDefaults(QueryTicketAssignmentSchema, search),
    loader: async ({ context, deps }): Promise<void> => {
        try {
            await context.queryClient.query({ ...ticketQueries.assignments(deps), staleTime: "static" });
        } catch (error) {
            if (isAuthError(error)) throw error;
        }
    },
    pendingComponent: TableSkeleton,
    head: ({ match }) => pageHead("Penugasan Tiket", match.context),
    component: TicketAssignmentPage,
});
