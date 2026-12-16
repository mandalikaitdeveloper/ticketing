import { createFileRoute } from "@tanstack/react-router";
import { requireRole } from "@/features/auth/require-role";
import { TicketCreatePage } from "@/features/ticket/components/ticket-create-page";
import { PERMISSIONS } from "@/shared/permissions";

export const Route = createFileRoute("/(application)/ticket/new")({
    beforeLoad: ({ context }) => requireRole(context.store, "requester", PERMISSIONS.ticketing.roleRequester),
    component: TicketCreatePage,
});
