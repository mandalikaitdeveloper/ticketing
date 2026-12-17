import { createFileRoute } from "@tanstack/react-router";
import { requirePermission } from "@/features/auth/require-permission";
import { PERMISSIONS } from "@ticketing/shared/rbac/permissions";
import { QueryHolidayListSchema } from "@ticketing/shared/holiday/holiday.schema";
import { holidayQueries } from "@/features/holiday/holiday.queries";
import { HolidayPage } from "@/features/holiday/components";

export const Route = createFileRoute("/(application)/holiday/")({
    beforeLoad: ({ context }) => requirePermission(context.store, PERMISSIONS.ticketing.holidayRead),
    validateSearch: (search) => QueryHolidayListSchema.parse(search),
    loaderDeps: ({ search }) => ({ search }),
    loader: ({ context, deps }) => context.queryClient.query({ ...holidayQueries.list(deps.search), staleTime: "static" }),
    component: HolidayPage,
});
