import { createFileRoute, Navigate } from "@tanstack/react-router";
import { usePageTitle } from "@/components/providers/page-title";
import { Skeleton } from "@/components/ui/skeleton";
import { homeFor } from "@/features/auth/home-page";
import { useMe } from "@/features/me/use.me";
import { defaultAssignmentSearch } from "@/features/ticket/ticket.queries";
import { defaultWorklistSearch } from "@/features/ticket/work/work.queries";
import { brand } from "@/lib/brand";
import { pageHead } from "@/lib/page-head";

export const Route = createFileRoute("/(application)/")({
    head: ({ match }) => pageHead("Dashboard", match.context),
    component: Home,
});

/**
 * Home resolver: the first matching key decides the home page (docs/modules/rbac/ui.md → Home page by keys).
 * It reads the keys of the session, not the effective keys, so an `is_system` account without a ticket key
 * sees the dashboard. It waits for `/me` and never redirects before the keys are known.
 */
function Home() {
    const session = useMe().data;
    if (!session) return <div role="status" aria-label="Memuat" aria-busy="true"><Skeleton className="h-24 w-full max-w-xl" /></div>;
    const home = homeFor(session.permissions, session.is_system);
    if (home.kind === "assignments") return <Navigate to="/ticket/assignment" search={defaultAssignmentSearch} replace />;
    if (home.kind === "worklist") return <Navigate to="/ticket/worklist" search={defaultWorklistSearch} replace />;
    if (home.kind === "mine") return <Navigate to="/ticket" replace />;
    return <Dashboard />;
}

export function Dashboard() {
    usePageTitle("Dashboard");
    const today = new Date().toLocaleDateString("id-ID", {
        day: "numeric",
        month: "long",
        year: "numeric",
    });

    return (
        <div className="flex w-full flex-col gap-6">
            <div className="flex flex-col gap-1">
                <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-primary">
                    Ringkasan
                </span>
                <h1 className="text-2xl font-bold leading-tight tracking-tight text-foreground md:text-[28px]">
                    Dashboard
                </h1>
                <p className="text-sm text-muted-foreground">
                    Selamat datang di {brand.name} &middot; per {today}
                </p>
            </div>
        </div>
    );
}
