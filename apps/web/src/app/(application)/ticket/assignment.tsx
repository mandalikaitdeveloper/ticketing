import { createFileRoute } from "@tanstack/react-router";
import { QueryTicketAssignmentSchema, type QueryTicketAssignmentDTO } from "@ticketing/shared/ticket/ticket.schema";
import { TableSkeleton } from "@/components/ui/usage/table.skeleton";
import { requireRole } from "@/features/auth/require-role";
import { TicketAssignmentPage } from "@/features/ticket/components/queue";
import { ticketQueries } from "@/features/ticket/ticket.queries";
import { isAuthError } from "@/lib/list-page";
import { PERMISSIONS } from "@/shared/permissions";

export const Route = createFileRoute("/(application)/ticket/assignment")({
    beforeLoad: ({ context }) => requireRole(context.store, "it_admin", PERMISSIONS.ticketing.roleItAdmin),
    validateSearch: (search): QueryTicketAssignmentDTO => QueryTicketAssignmentSchema.parse(search),
    loaderDeps: ({ search }): QueryTicketAssignmentDTO => QueryTicketAssignmentSchema.parse(search),
    loader: async ({ context, deps }): Promise<void> => {
        try {
            await context.queryClient.query({ ...ticketQueries.assignments(deps), staleTime: "static" });
        } catch (error) {
            if (isAuthError(error)) throw error;
        }
    },
    pendingComponent: TableSkeleton,
    component: TicketAssignmentPage,
});
