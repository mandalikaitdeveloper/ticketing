import { createFileRoute, type SearchSchemaInput } from "@tanstack/react-router";
import type { QueryOutletListDTO } from "@ticketing/shared/outlet/outlet.schema";
import { OutletListPage } from "@/features/outlet/components";
import { OutletListRouteError } from "@/features/outlet/components/route-error";
import { OutletListSkeleton } from "@/features/outlet/components/skeleton";
import { requireOutletRead } from "@/features/outlet/outlet.guard";
import { outletQueries } from "@/features/outlet/outlet.queries";
import { normalizeOutletSearch } from "@/features/outlet/outlet.utils";

// The URL may omit every key. `SearchSchemaInput` makes `navigate` accept that input.
type SearchInput = Partial<QueryOutletListDTO> & SearchSchemaInput;

export const Route = createFileRoute("/(application)/outlet/")({
    // The permission check comes first: a denied user never reaches the loader.
    beforeLoad: ({ context }) => requireOutletRead(context.store),
    // An invalid value falls back to its default: the search never fails.
    validateSearch: (search: SearchInput) => normalizeOutletSearch(search),
    loaderDeps: ({ search }) => ({ search }),
    loader: ({ context, deps }) =>
        context.queryClient.query({ ...outletQueries.list(deps.search), staleTime: "static" }),
    pendingComponent: () => <OutletListSkeleton />,
    errorComponent: OutletListRouteError,
    component: OutletListPage,
});
