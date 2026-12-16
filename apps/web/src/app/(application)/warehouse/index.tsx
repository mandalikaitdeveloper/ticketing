import { createFileRoute, type SearchSchemaInput } from "@tanstack/react-router";
import type { QueryWarehouseListDTO } from "@ticketing/shared/warehouse/warehouse.schema";
import { WarehouseListPage } from "@/features/warehouse/components";
import { WarehouseListRouteError } from "@/features/warehouse/components/route-error";
import { WarehouseListSkeleton } from "@/features/warehouse/components/skeleton";
import { requireWarehouseRead } from "@/features/warehouse/warehouse.guard";
import { warehouseQueries } from "@/features/warehouse/warehouse.queries";
import { normalizeWarehouseSearch } from "@/features/warehouse/warehouse.utils";

// The URL may omit every key. `SearchSchemaInput` makes `navigate` accept that input.
type SearchInput = Partial<QueryWarehouseListDTO> & SearchSchemaInput;

export const Route = createFileRoute("/(application)/warehouse/")({
    // The permission check comes first: a denied user never reaches the loader.
    beforeLoad: ({ context }) => requireWarehouseRead(context.store),
    // An invalid value falls back to its default: the search never fails.
    validateSearch: (search: SearchInput) => normalizeWarehouseSearch(search),
    loaderDeps: ({ search }) => ({ search }),
    loader: ({ context, deps }) => context.queryClient.query({ ...warehouseQueries.list(deps.search), staleTime: "static" }),
    pendingComponent: () => <WarehouseListSkeleton />,
    errorComponent: WarehouseListRouteError,
    component: WarehouseListPage,
});
