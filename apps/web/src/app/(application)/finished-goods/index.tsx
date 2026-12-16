import { createFileRoute, redirect, type SearchSchemaInput } from "@tanstack/react-router";
import type { QueryFinishedGoodsListDTO } from "@ticketing/shared/finished-goods/finished-goods.schema";
import { TableSkeleton } from "@/components/ui/usage/table.skeleton";
import { FinishedGoodsPage } from "@/features/finished-goods/components";
import { FinishedGoodsRouteError } from "@/features/finished-goods/components/route-error";
import { requireFinishedGoodsRead } from "@/features/finished-goods/finished-goods.guard";
import { finishedGoodsQueries } from "@/features/finished-goods/finished-goods.queries";
import { firstPageSearch, hasLegacyCursor, normalizeListSearch } from "@/features/finished-goods/finished-goods.utils";

// The URL may omit every key. `SearchSchemaInput` makes `navigate` accept that input.
type SearchInput = Partial<QueryFinishedGoodsListDTO> & SearchSchemaInput;

export const Route = createFileRoute("/(application)/finished-goods/")({
    // The permission check comes first: a denied user never reaches the redirect or the loader.
    beforeLoad: ({ context, location }) => {
        requireFinishedGoodsRead(context.store);
        // An old cursor bookmark moves to page 1 with its valid state. The cursor is never sent upstream.
        if (hasLegacyCursor(location.search)) {
            throw redirect({ to: "/finished-goods", search: firstPageSearch(location.search), replace: true });
        }
    },
    validateSearch: (search: SearchInput) => normalizeListSearch(search),
    loaderDeps: ({ search }) => ({ search }),
    // Only the list. The filter options load from the page, so their failure never blocks it.
    loader: ({ context, deps }) => context.queryClient.query(finishedGoodsQueries.list(deps.search)),
    pendingComponent: () => <TableSkeleton />,
    errorComponent: FinishedGoodsRouteError,
    component: FinishedGoodsPage,
});
