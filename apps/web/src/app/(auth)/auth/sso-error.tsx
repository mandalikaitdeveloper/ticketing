import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { SsoErrorPage } from "@/features/auth/components";

// The API callback redirects here with `reason` (docs/modules/auth/api.md). Any value is accepted;
// `ssoErrorMessage` maps an unknown value to the generic text.
const SsoErrorSearchSchema = z.object({ reason: z.string().optional().catch(undefined) });

export const Route = createFileRoute("/(auth)/auth/sso-error")({
  validateSearch: SsoErrorSearchSchema,
  component: SsoErrorRoute,
});

function SsoErrorRoute() {
  const { reason } = Route.useSearch();
  return <SsoErrorPage reason={reason} />;
}
