import { createFileRoute } from "@tanstack/react-router";
import { SignedOutPage } from "@/features/auth/components";

// ERP returns the browser here after the end-session redirect (AC24). Public page.
export const Route = createFileRoute("/(auth)/auth/signed-out")({
  component: SignedOutPage,
});
