import { Link, useParams } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import type { ResponseOutletDetailDTO } from "@ticketing/shared/outlet/outlet.schema";
import { Can } from "@/components/auth/can";
import { usePageTitle } from "@/components/providers/page-title";
import { RouteError } from "@/components/route-error";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { InfoField } from "@/components/ui/info-field";
import { ApiClientError } from "@/lib/api";
import { formatCoordinates } from "@/lib/detail-page";
import { isAuthError } from "@/lib/list-page";
import { formatWib } from "@/lib/utils";
import { PERMISSIONS } from "@/shared/permissions";
import { OUTLET_TYPE_LABELS } from "../outlet.labels";
import { useOutletAccess, useOutletDetail } from "../use.outlet";
import { OutletDetailRouteError } from "./route-error";
import { OutletDetailSkeleton } from "./skeleton";

const ROUTE_ID = "/(application)/outlet/$code/" as const;

const DENIED = new ApiClientError(403, "Anda tidak memiliki izin untuk membuka Outlet.");

const EMPTY = "–";

function BackToList() {
    return (
        <div>
            <Button asChild variant="ghost" size="sm" className="px-0 has-[>svg]:px-0 hover:bg-transparent">
                <Link to="/outlet">
                    <ArrowLeft aria-hidden="true" className="size-4" />
                    Kembali ke Daftar
                </Link>
            </Button>
        </div>
    );
}

function OutletHeader({ outlet }: { outlet: ResponseOutletDetailDTO }) {
    return (
        <header className="flex flex-col gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">{outlet.name}</h1>
            <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-sm font-bold text-foreground">{outlet.code}</span>
                <span className="text-sm text-muted-foreground">{outlet.slug}</span>
                {/* The status is always Aktif: DRP never shows a deleted outlet (BR9). */}
                <Badge variant="outline" className="border-success/25 bg-success/10 text-success">
                    Aktif
                </Badge>
                <Badge variant="outline">{OUTLET_TYPE_LABELS[outlet.type]}</Badge>
            </div>
        </header>
    );
}

function KeyFacts({ outlet }: { outlet: ResponseOutletDetailDTO }) {
    // formatCoordinates is shared with Gudang and answers "-": the Outlet screen shows "–" (ui.md).
    const coordinates = formatCoordinates(outlet.latitude, outlet.longitude);
    return (
        <Card className="grid grid-cols-1 gap-4 px-4 sm:grid-cols-2 xl:grid-cols-5">
            <InfoField label="Telepon">{outlet.phone || EMPTY}</InfoField>
            <InfoField label="Koordinat">{coordinates === "-" ? EMPTY : coordinates}</InfoField>
            <InfoField label="Alamat">{outlet.address || EMPTY}</InfoField>
            <InfoField label="Dibuat">{formatWib(outlet.created_at)}</InfoField>
            <InfoField label="Diperbarui">{formatWib(outlet.updated_at)}</InfoField>
        </Card>
    );
}

// The API sends the suppliers in priority order (BR10). A link needs drp:warehouse:read: the gate is
// UX only, the Gudang route guard and the API requirePerm decide (FS01).
function SupplierName({ supplier }: { supplier: ResponseOutletDetailDTO["suppliers"][number] }) {
    const name = <span className="min-w-0 truncate font-semibold text-foreground">{supplier.name}</span>;
    return (
        <Can perm={PERMISSIONS.ticketing.warehouseRead} fallback={name}>
            <Link
                to="/warehouse/$slug"
                params={{ slug: supplier.slug }}
                // No preload: a hover would send one detail read per row to the API and to ERP.
                preload={false}
                className="min-w-0 truncate font-semibold text-primary hover:underline"
            >
                {supplier.name}
            </Link>
        </Can>
    );
}

function Suppliers({ suppliers }: { suppliers: ResponseOutletDetailDTO["suppliers"] }) {
    return (
        <section className="flex flex-col gap-2">
            <h2 className="text-sm font-bold text-foreground">Gudang Pemasok ({suppliers.length})</h2>
            {suppliers.length === 0 ? (
                <p className="text-sm text-muted-foreground">Belum ada gudang pemasok.</p>
            ) : (
                <ul className="divide-y divide-border rounded-md border border-border bg-card">
                    {suppliers.map((supplier) => (
                        <li key={supplier.slug} className="flex items-center justify-between gap-3 px-4 py-2 text-sm">
                            <SupplierName supplier={supplier} />
                            <span className="shrink-0 whitespace-nowrap text-right text-xs tabular-nums text-muted-foreground">
                                Prioritas {supplier.priority}
                            </span>
                        </li>
                    ))}
                </ul>
            )}
        </section>
    );
}

export function OutletDetailPage() {
    usePageTitle("Detail Outlet");
    const { code } = useParams({ from: ROUTE_ID });
    const access = useOutletAccess();
    // No permission, no request: the route guard skips an unloaded user, the API still decides.
    const detail = useOutletDetail(code, { enabled: access === "allowed" });

    if (access === "pending") return <OutletDetailSkeleton />;

    // A 401 is not a permission answer: show the same Akses Ditolak view as for a 403.
    if (access === "denied" || (detail.isError && isAuthError(detail.error))) return <RouteError error={DENIED} />;

    // A 404 or 422 shows Outlet Tidak Ditemukan, any other error Outlet Gagal Dimuat with Coba Lagi.
    if (detail.isError) {
        return <OutletDetailRouteError error={detail.error} reset={() => void detail.refetch()} />;
    }

    if (!detail.data) return <OutletDetailSkeleton />;

    return (
        <div className="flex w-full flex-col gap-5">
            <BackToList />
            <OutletHeader outlet={detail.data} />
            <KeyFacts outlet={detail.data} />
            <Suppliers suppliers={detail.data.suppliers} />
        </div>
    );
}
