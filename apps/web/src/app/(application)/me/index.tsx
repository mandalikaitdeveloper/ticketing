import { createFileRoute } from "@tanstack/react-router";
import { MeProfilePage } from "@/features/me/components";
import { pageHead } from "@/lib/page-head";

// Self-service screen (S01): the shell guard only. The shell already loaded GET /api/app/me.
export const Route = createFileRoute("/(application)/me/")({
    head: ({ match }) => pageHead("Profil", match.context),
    component: MeProfilePage,
});
