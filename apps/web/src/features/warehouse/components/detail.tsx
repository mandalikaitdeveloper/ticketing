import { Link, useParams } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import type { ResponseWarehouseDetailDTO } from "@ticketing/shared/warehouse/warehouse.schema";
import { Can } from "@/components/auth/can";
import { usePageTitle } from "@/components/providers/page-title";
import { RouteError } from "@/components/route-error";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { InfoField } from "@/components/ui/info-field";
import { OUTLET_TYPE_LABELS } from "@/features/outlet/outlet.labels";
import { ApiClientError } from "@/lib/api";
import { formatCoordinates } from "@/lib/detail-page";
import { isAuthError } from "@/lib/list-page";
import { formatWib } from "@/lib/utils";
import { PERMISSIONS } from "@/shared/permissions";
import { useWarehouseAccess, useWarehouseDetail } from "../use.warehouse";
import { WAREHOUSE_STOCK_ROLE_LABELS, WAREHOUSE_TYPE_LABELS } from "../warehouse.labels";
import { WarehouseDetailRouteError } from "./route-error";
import { WarehouseDetailSkeleton } from "./skeleton";

const ROUTE_ID = "/(application)/warehouse/$slug/" as const;

const DENIED = new ApiClientError(403, "Anda tidak memiliki izin untuk membuka Gudang.");

function BackToList() {
    return (
        <div>
            <Button asChild variant="ghost" size="sm" className="px-0 has-[>svg]:px-0 hover:bg-transparent">
                <Link to="/warehouse">
                    <ArrowLeft aria-hidden="true" className="size-4" />
                    Kembali ke Daftar
                </Link>
            </Button>
        </div>
    );
}

function WarehouseHeader({ warehouse }: { warehouse: ResponseWarehouseDetailDTO }) {
    return (
        <header className="flex flex-col gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">{warehouse.name}</h1>
            <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm text-muted-foreground">{warehouse.slug}</span>
                {/* The status is always Aktif: DRP never shows a deleted warehouse (BR9). */}
                <Badge variant="outline" className="border-success/25 bg-success/10 text-success">
                    Aktif
                </Badge>
                {warehouse.type.map((type) => (
                    <Badge key={type} variant="outline">
                        {WAREHOUSE_TYPE_LABELS[type]}
                    </Badge>
                ))}
                <Badge variant="secondary">{WAREHOUSE_STOCK_ROLE_LABELS[warehouse.stock_role]}</Badge>
            </div>
        </header>
    );
}

function KeyFacts({ warehouse }: { warehouse: ResponseWarehouseDetailDTO }) {
    return (
        <Card className="grid grid-cols-1 gap-4 px-4 sm:grid-cols-2 xl:grid-cols-4">
            <InfoField label="Alamat">{warehouse.address ?? "-"}</InfoField>
            <InfoField label="Koordinat">{formatCoordinates(warehouse.latitude, warehouse.longitude)}</InfoField>
            <InfoField label="Dibuat">{formatWib(warehouse.created_at)}</InfoField>
            <InfoField label="Diperbarui">{formatWib(warehouse.updated_at)}</InfoField>
        </Card>
    );
}

// The outlet name links to the Outlet detail only with drp:outlet:read. The gate is UX only: the
// Outlet route guard and the API requirePerm decide (FS01).
type OutletNameProps = { outlet: ResponseWarehouseDetailDTO["outlets"][number] };

function OutletName({ outlet }: OutletNameProps) {
    const name = <span className="min-w-0 truncate font-semibold text-foreground">{outlet.name}</span>;
    return (
        <Can perm={PERMISSIONS.ticketing.outletRead} fallback={name}>
            <Link
                to="/outlet/$code"
                params={{ code: outlet.code }}
                // No preload: a hover would send one detail read per row to the API and to ERP.
                preload={false}
                className="min-w-0 truncate font-semibold text-primary hover:underline"
            >
                {outlet.name}
            </Link>
        </Can>
    );
}

// The API sorts the outlets by name. The list shows them as sent.
function SuppliedOutlets({ outlets }: { outlets: ResponseWarehouseDetailDTO["outlets"] }) {
    return (
        <section className="flex flex-col gap-2">
            <h2 className="text-sm font-bold text-foreground">Outlet Yang Disuplai ({outlets.length})</h2>
            {outlets.length === 0 ? (
                <p className="text-sm text-muted-foreground">Belum menyuplai outlet.</p>
            ) : (
                <ul className="divide-y divide-border rounded-md border border-border bg-card">
                    {outlets.map((outlet) => (
                        <li key={outlet.slug} className="flex items-center justify-between gap-3 px-4 py-2 text-sm">
                            <div className="flex min-w-0 items-center gap-3">
                                <Badge variant="outline" className="shrink-0">
                                    {OUTLET_TYPE_LABELS[outlet.type]}
                                </Badge>
                                <OutletName outlet={outlet} />
                                <span className="shrink-0 text-xs text-muted-foreground">{outlet.code}</span>
                            </div>
                            <span className="shrink-0 whitespace-nowrap text-right text-xs tabular-nums text-muted-foreground">
                                Prioritas {outlet.priority}
                            </span>
                        </li>
                    ))}
                </ul>
            )}
        </section>
    );
}

export function WarehouseDetailPage() {
    usePageTitle("Detail Gudang");
    const { slug } = useParams({ from: ROUTE_ID });
    const access = useWarehouseAccess();
    // No permission, no request: the route guard skips an unloaded user, the API still decides.
    const detail = useWarehouseDetail(slug, { enabled: access === "allowed" });

    if (access === "pending") return <WarehouseDetailSkeleton />;

    // A 401 is not a permission answer: show the same Akses Ditolak view as for a 403.
    if (access === "denied" || (detail.isError && isAuthError(detail.error))) return <RouteError error={DENIED} />;

    // A 404 or 422 shows Gudang Tidak Ditemukan, any other error Gudang Gagal Dimuat with Coba Lagi.
    if (detail.isError) {
        return <WarehouseDetailRouteError error={detail.error} reset={() => void detail.refetch()} />;
    }

    if (!detail.data) return <WarehouseDetailSkeleton />;

    return (
        <div className="flex w-full flex-col gap-5">
            <BackToList />
            <WarehouseHeader warehouse={detail.data} />
            <KeyFacts warehouse={detail.data} />
            <SuppliedOutlets outlets={detail.data.outlets} />
        </div>
    );
}
