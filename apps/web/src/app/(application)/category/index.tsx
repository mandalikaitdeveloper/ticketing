import { createFileRoute } from "@tanstack/react-router";
import { pageHead } from "@/lib/page-head";
import { requirePermission } from "@/features/auth/require-permission";
import { PERMISSIONS } from "@ticketing/shared/rbac/permissions";
import { CategorySearchSchema } from "@/features/category/category.labels";
import { categoryQueries } from "@/features/category/category.queries";
import { CategoryPage } from "@/features/category/components";
import { searchOrDefaults } from "@/lib/route-input";

export const Route = createFileRoute("/(application)/category/")({
    beforeLoad: ({ context }) => requirePermission(context.store, PERMISSIONS.ticketing.categoryManage),
    head: ({ match }) => pageHead("Kategori", match.context),
    validateSearch: (search) => searchOrDefaults(CategorySearchSchema, search),
    component: CategoryPage,
    loader: ({ context }) => context.queryClient.query({ ...categoryQueries.list(), staleTime: "static" }),
});
