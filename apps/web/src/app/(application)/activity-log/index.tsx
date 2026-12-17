import { createFileRoute } from "@tanstack/react-router";
import { pageHead } from "@/lib/page-head";
import {
    activityLogQueries,
} from "@/features/activity-log/activity-log.queries";
import { QueryActivityLogSchema } from "@ticketing/shared/activity-log/activity-log.schema";
import { ActivityLogPage } from "@/features/activity-log/components";
import { requirePermission } from "@/features/auth/require-permission";
import { searchOrDefaults } from "@/lib/route-input";
import { PERMISSIONS } from "@/shared/permissions";

export const Route = createFileRoute("/(application)/activity-log/")({
    head: () => pageHead("Log Aktivitas"),
    validateSearch: (search) => searchOrDefaults(QueryActivityLogSchema, search),
    loaderDeps: ({ search }) => ({ search: searchOrDefaults(QueryActivityLogSchema, search) }),
    loader: ({ context, deps }) =>
        context.queryClient.ensureQueryData(activityLogQueries.list(deps.search)),
    beforeLoad: ({ context }) => requirePermission(context.store, PERMISSIONS.ticketing.activityLogRead),
    component: ActivityLogPage,
    pendingComponent: () => (
        <div className="p-8 text-center text-muted-foreground">Memuat log aktivitas…</div>
    ),
});
