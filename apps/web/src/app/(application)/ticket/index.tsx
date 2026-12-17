import { createFileRoute } from "@tanstack/react-router";
import { QueryTicketSchema, type QueryTicketDTO } from "@ticketing/shared/ticket/ticket.schema";
import { TableSkeleton } from "@/components/ui/usage/table.skeleton";
import { requirePermission } from "@/features/auth/require-permission";
import { TicketList } from "@/features/ticket/components";
import { ticketQueries } from "@/features/ticket/ticket.queries";
import { isAuthError } from "@/lib/list-page";
import { pageHead } from "@/lib/page-head";
import { searchOrDefaults } from "@/lib/route-input";
import { PERMISSIONS } from "@/shared/permissions";

export const Route = createFileRoute("/(application)/ticket/")({
    beforeLoad: ({ context }) => requirePermission(context.store, PERMISSIONS.ticketing.ticketReadOwn),
    validateSearch: (search): QueryTicketDTO => searchOrDefaults(QueryTicketSchema, search),
    loaderDeps: ({ search }): QueryTicketDTO => searchOrDefaults(QueryTicketSchema, search),
    loader: async ({ context, deps }): Promise<void> => {
        try {
            await context.queryClient.query({ ...ticketQueries.list(deps), staleTime: "static" });
        } catch (error) {
            if (isAuthError(error)) throw error;
        }
    },
    pendingComponent: TableSkeleton,
    head: ({ match }) => pageHead("Tiket Saya", match.context),
    component: TicketList,
});
