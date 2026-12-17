import { createFileRoute } from "@tanstack/react-router";
import { requirePermission } from "@/features/auth/require-permission";
import { TicketCreatePage } from "@/features/ticket/components/ticket-create-page";
import { PERMISSIONS } from "@/shared/permissions";

export const Route = createFileRoute("/(application)/ticket/new")({
    beforeLoad: ({ context }) => requirePermission(context.store, PERMISSIONS.ticketing.ticketCreate),
    component: TicketCreatePage,
});
