import { createFileRoute, Navigate } from "@tanstack/react-router";
import { usePageTitle } from "@/components/providers/page-title";
import { brand } from "@/lib/brand";
import { ROLE_LABELS } from "@/features/me/me.labels";
import { useMeRole } from "@/features/me/use.me";
import { defaultAssignmentSearch } from "@/features/ticket/ticket.queries";

export const Route = createFileRoute("/(application)/")({
    component: Home,
});

function Home() {
    const role = useMeRole();
    if (role === "requester") return <Navigate to="/ticket" replace />;
    if (role === "it_admin") return <Navigate to="/ticket/assignment" search={defaultAssignmentSearch} replace />;
    return <Dashboard />;
}

export function Dashboard() {
    usePageTitle("Dashboard");
    const role = useMeRole();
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
                {role && <p className="text-sm text-muted-foreground">Anda masuk sebagai {ROLE_LABELS[role]}</p>}
            </div>
        </div>
    );
}
