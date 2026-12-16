import { createFileRoute, type SearchSchemaInput } from "@tanstack/react-router";
import type { QueryFgGroupingDTO } from "@ticketing/shared/fg-grouping/fg-grouping.schema";
import { FgGroupingPage } from "@/features/fg-grouping/components";
import { FgGroupingRouteError } from "@/features/fg-grouping/components/route-error";
import { FgGroupingListSkeleton } from "@/features/fg-grouping/components/skeleton";
import { requireFgGroupingRead } from "@/features/fg-grouping/fg-grouping.guard";
import { fgGroupingQueries } from "@/features/fg-grouping/fg-grouping.queries";
import { normalizeFgGroupingSearch } from "@/features/fg-grouping/fg-grouping.utils";

// The URL may omit every key. `SearchSchemaInput` makes `navigate` accept that input.
type SearchInput = Partial<QueryFgGroupingDTO> & SearchSchemaInput;

export const Route = createFileRoute("/(application)/fg-grouping/")({
    // The permission check comes first: a denied user never reaches the loader.
    beforeLoad: ({ context }) => requireFgGroupingRead(context.store),
    // An invalid value falls back to its default: the search never fails.
    validateSearch: (search: SearchInput) => normalizeFgGroupingSearch(search),
    loaderDeps: ({ search }) => ({ search }),
    // Static stale time (FD05): the loader never refetches a page the page hook already holds.
    loader: ({ context, deps }) =>
        context.queryClient.query({ ...fgGroupingQueries.list(deps.search), staleTime: "static" }),
    pendingComponent: () => <FgGroupingListSkeleton />,
    errorComponent: FgGroupingRouteError,
    component: FgGroupingPage,
});
