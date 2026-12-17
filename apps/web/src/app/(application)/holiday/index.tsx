import { createFileRoute } from "@tanstack/react-router";
import { pageHead } from "@/lib/page-head";
import { requirePermission } from "@/features/auth/require-permission";
import { PERMISSIONS } from "@ticketing/shared/rbac/permissions";
import { QueryHolidayListSchema } from "@ticketing/shared/holiday/holiday.schema";
import { holidayQueries } from "@/features/holiday/holiday.queries";
import { HolidayPage } from "@/features/holiday/components";
import { searchOrDefaults } from "@/lib/route-input";

export const Route = createFileRoute("/(application)/holiday/")({
    beforeLoad: ({ context }) => requirePermission(context.store, PERMISSIONS.ticketing.holidayRead),
    validateSearch: (search) => searchOrDefaults(QueryHolidayListSchema, search),
    loaderDeps: ({ search }) => ({ search: searchOrDefaults(QueryHolidayListSchema, search) }),
    loader: ({ context, deps }) => context.queryClient.query({ ...holidayQueries.list(deps.search), staleTime: "static" }),
    head: ({ match }) => pageHead("Hari Libur", match.context),
    component: HolidayPage,
});
