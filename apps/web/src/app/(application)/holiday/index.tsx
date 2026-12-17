import { createFileRoute, redirect } from "@tanstack/react-router";
import { ApiClientError } from "@/lib/api";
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
    loader: async ({ context, deps }) => {
        try {
            return await context.queryClient.query({ ...holidayQueries.list(deps.search), staleTime: "static" });
        } catch (error) {
            // R3-1: the API serves the previous, the current, and the next two years and answers 422 for another one.
            // A year in the URL that it refuses is a bad param like the others: open the page without it (the current year).
            if (deps.search.year !== undefined && error instanceof ApiClientError && error.status === 422) throw redirect({ to: "/holiday", search: {} });
            throw error;
        }
    },
    head: ({ match }) => pageHead("Hari Libur", match.context),
    component: HolidayPage,
});
