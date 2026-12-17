import { createFileRoute } from "@tanstack/react-router";
import { ParamTicketSchema, QueryTicketChangeSchema } from "@ticketing/shared/ticket/ticket.schema";
import { QueryTicketReplySchema } from "@ticketing/shared/ticket/reply/reply.schema";
import { Skeleton } from "@/components/ui/skeleton";
import { requirePermission } from "@/features/auth/require-permission";
import { TicketDetailPage } from "@/features/ticket/components/ticket-detail-page";
import { ticketQueries } from "@/features/ticket/ticket.queries";
import { isAuthError } from "@/lib/list-page";
import { pageHead } from "@/lib/page-head";
import { paramsOrNotFound, searchOrDefaults } from "@/lib/route-input";
import { PERMISSIONS } from "@/shared/permissions";

const DetailSearchSchema = QueryTicketChangeSchema.pick({ page: true })
    .extend({ reply_page: QueryTicketReplySchema.shape.page });

export const Route = createFileRoute("/(application)/ticket/$number")({
    head: ({ params, match }) => pageHead(`TKT-${params.number}`, match.context),
    beforeLoad: ({ context }) => requirePermission(context.store, [
        PERMISSIONS.ticketing.ticketReadOwn, PERMISSIONS.ticketing.ticketReadAssigned, PERMISSIONS.ticketing.ticketReadAll,
    ]),
    params: {
        parse: (params) => ({ number: String(paramsOrNotFound(ParamTicketSchema, params).number) }),
    },
    validateSearch: (search): { page: number; reply_page: number } => searchOrDefaults(DetailSearchSchema, search),
    loader: async ({ context, params }): Promise<void> => {
        try {
            await context.queryClient.query({ ...ticketQueries.detail(Number(params.number)), staleTime: "static" });
        } catch (error) {
            if (isAuthError(error)) throw error;
        }
    },
    pendingComponent: () => <Skeleton className="h-72 max-w-4xl" />,
    component: TicketDetailRoute,
});

function TicketDetailRoute() {
    const { number } = Route.useParams();
    const { page, reply_page: replyPage } = searchOrDefaults(DetailSearchSchema, Route.useSearch());
    const navigate = Route.useNavigate();
    return <TicketDetailPage key={number} number={Number(number)} page={page} replyPage={replyPage}
        onHistoryPageChange={(next) => { void navigate({ search: { page: next, reply_page: replyPage } }); }}
        onReplyPageChange={(next) => { void navigate({ search: { page, reply_page: next }, hash: "balasan" }); }} />;
}
