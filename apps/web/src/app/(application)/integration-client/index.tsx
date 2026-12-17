import { createFileRoute } from "@tanstack/react-router";
import { pageHead } from "@/lib/page-head";
import { requirePermission } from "@/features/auth/require-permission";
import { PERMISSIONS } from "@ticketing/shared/rbac/permissions";
import { QueryIntegrationClientSchema } from "@ticketing/shared/integration/client/client.schema";
import { integrationClientQueries } from "@/features/integration-client/integration-client.queries";
import { IntegrationClientList } from "@/features/integration-client/components";
import { searchOrDefaults } from "@/lib/route-input";

export const Route = createFileRoute("/(application)/integration-client/")({
    beforeLoad: ({ context }) => requirePermission(context.store, PERMISSIONS.ticketing.integrationRead),
    validateSearch: (search) => searchOrDefaults(QueryIntegrationClientSchema, search),
    loaderDeps: ({ search }) => ({ search: searchOrDefaults(QueryIntegrationClientSchema, search) }),
    loader: ({ context, deps }) => context.queryClient.ensureQueryData(integrationClientQueries.list(deps.search)),
    head: ({ match }) => pageHead("Integrasi API", match.context),
    component: IntegrationClientList,
});
