import { createFileRoute } from "@tanstack/react-router";
import { requirePermission } from "@/features/auth/require-permission";
import { DashboardPage } from "@/features/ticket/dashboard/components/dashboard-page";
import { PERMISSIONS } from "@/shared/permissions";

// Each card loads on its own inside the page, so the loader prefetches nothing and one failure hides no other card.
export const Route = createFileRoute("/(application)/ticket/dashboard")({
    beforeLoad: ({ context }) => requirePermission(context.store, PERMISSIONS.ticketing.dashboardRead),
    component: DashboardPage,
});
