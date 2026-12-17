import { createFileRoute } from "@tanstack/react-router";
import { pageHead } from "@/lib/page-head";
import { QueryDepartmentSchema, type QueryDepartmentDTO } from "@ticketing/shared/department/department.schema";
import { DepartmentList } from "@/features/department/components";
import { departmentQueries } from "@/features/department/department.queries";
import { requirePermission } from "@/features/auth/require-permission";
import { TableSkeleton } from "@/components/ui/usage/table.skeleton";
import { isAuthError } from "@/lib/list-page";
import type { jotaiStore } from "@/lib/store";
import { searchOrDefaults } from "@/lib/route-input";
import { PERMISSIONS } from "@/shared/permissions";

export function requireDepartmentPermission(store: typeof jotaiStore) {
    requirePermission(store, PERMISSIONS.ticketing.departmentRead);
}

export const Route = createFileRoute("/(application)/department/")({
    beforeLoad: ({ context }) => requireDepartmentPermission(context.store),
    validateSearch: (search): QueryDepartmentDTO => searchOrDefaults(QueryDepartmentSchema, search),
    loaderDeps: ({ search }): { search: QueryDepartmentDTO } => ({ search: searchOrDefaults(QueryDepartmentSchema, search) }),
    loader: async ({ context, deps }): Promise<void> => {
        try {
            await context.queryClient.query({ ...departmentQueries.list(deps.search), staleTime: "static" });
        } catch (error) {
            if (isAuthError(error)) throw error;
        }
    },
    pendingComponent: TableSkeleton,
    // `head` stays after `validateSearch` and the loader: an earlier `match.context` read breaks the type inference of `search`.
    head: ({ match }) => pageHead("Departemen", match.context),
    component: DepartmentList,
});
