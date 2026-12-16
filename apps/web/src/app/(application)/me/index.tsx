import { createFileRoute } from "@tanstack/react-router";
import { MeProfilePage } from "@/features/me/components";

// Self-service screen (S01): the shell guard only. The shell already loaded GET /api/app/me.
export const Route = createFileRoute("/(application)/me/")({
    component: MeProfilePage,
});
