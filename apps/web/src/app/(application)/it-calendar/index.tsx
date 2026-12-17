import { createFileRoute } from "@tanstack/react-router";
import { pageHead } from "@/lib/page-head";
import { requirePermission } from "@/features/auth/require-permission";
import { permissionsAtom } from "@/features/auth/auth.store";
import { calendarEntriesParams, calendarQueries } from "@/features/it-calendar/it-calendar.queries";
import { dropForbiddenFilters, parseCalendarSearch } from "@/features/it-calendar/it-calendar.schema";
import { ItCalendarPage } from "@/features/it-calendar/components/it-calendar-page";
import { PERMISSIONS } from "@/shared/permissions";

export const Route = createFileRoute("/(application)/it-calendar/")({
    beforeLoad: ({ context }) => requirePermission(context.store, PERMISSIONS.ticketing.calendarRead),
    validateSearch: (search) => parseCalendarSearch(search),
    loaderDeps: ({ search }) => ({ search }),
    // A failed read is not a route error: the page shows its own error state with "Coba Lagi" (AC38).
    loader: async ({ context, deps }) => {
        const search = dropForbiddenFilters(parseCalendarSearch(deps.search),context.store.get(permissionsAtom));
        await Promise.allSettled([
            context.queryClient.query({ ...calendarQueries.entries(calendarEntriesParams(search)), staleTime: "static" }),
            context.queryClient.query({ ...calendarQueries.itStaff(), staleTime: "static" }),
        ]);
    },
    head: ({ match }) => pageHead("Kalender IT", match.context),
    component: ItCalendarPage,
});
