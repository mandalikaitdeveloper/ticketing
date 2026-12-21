import { createFileRoute, Navigate } from "@tanstack/react-router";
import { homeForSession } from "@/components/layout/use.navigation";
import { Skeleton } from "@/components/ui/skeleton";
import { useMe } from "@/features/me/use.me";
import { defaultAssignmentSearch } from "@/features/ticket/ticket.queries";
import { defaultWorklistSearch } from "@/features/ticket/work/work.queries";
import { pageHead } from "@/lib/page-head";

export const Route = createFileRoute("/(application)/")({
    head: ({ match }) => pageHead("Memuat", match.context),
    component: Home,
});

/**
 * Home resolver (docs/modules/dashboard BR1–BR5): `/` shows no page of its own. It waits for `/me`, then replaces
 * the entry with the first matching destination. A session without a Ticketing key gets Akses Ditolak from the shell.
 */
function Home() {
    const session = useMe().data;
    if (!session) return <div role="status" aria-label="Memuat" aria-busy="true"><Skeleton className="h-24 w-full max-w-xl" /></div>;
    const home = homeForSession(session);
    if (home.kind === "assignments") return <Navigate to="/ticket/assignment" search={defaultAssignmentSearch} replace />;
    if (home.kind === "worklist") return <Navigate to="/ticket/worklist" search={defaultWorklistSearch} replace />;
    if (home.path === null) return null;
    return <Navigate to={home.path} replace />;
}
