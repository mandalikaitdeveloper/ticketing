import { createFileRoute } from "@tanstack/react-router";
import { QueryTicketSchema, type QueryTicketDTO } from "@ticketing/shared/ticket/ticket.schema";
import { TableSkeleton } from "@/components/ui/usage/table.skeleton";
import { requireRole } from "@/features/auth/require-role";
import { TicketList } from "@/features/ticket/components";
import { ticketQueries } from "@/features/ticket/ticket.queries";
import { isAuthError } from "@/lib/list-page";
import { PERMISSIONS } from "@/shared/permissions";

export const Route = createFileRoute("/(application)/ticket/")({
    beforeLoad: ({ context }) => requireRole(context.store, "requester", PERMISSIONS.ticketing.roleRequester),
    validateSearch: (search): QueryTicketDTO => QueryTicketSchema.parse(search),
    loaderDeps: ({ search }): QueryTicketDTO => QueryTicketSchema.parse(search),
    loader: async ({ context, deps }): Promise<void> => {
        try {
            await context.queryClient.query({ ...ticketQueries.list(deps), staleTime: "static" });
        } catch (error) {
            if (isAuthError(error)) throw error;
        }
    },
    pendingComponent: TableSkeleton,
    component: TicketList,
});
