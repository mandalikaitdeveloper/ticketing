import { createFileRoute } from "@tanstack/react-router";
import { requirePermission } from "@/features/auth/require-permission";
import { TicketCreatePage } from "@/features/ticket/components/ticket-create-page";
import { pageHead } from "@/lib/page-head";
import { PERMISSIONS } from "@/shared/permissions";

export const Route = createFileRoute("/(application)/ticket/new")({
    head: ({ match }) => pageHead("Buat Tiket", match.context),
    beforeLoad: ({ context }) => requirePermission(context.store, PERMISSIONS.ticketing.ticketCreate),
    component: TicketCreatePage,
});
