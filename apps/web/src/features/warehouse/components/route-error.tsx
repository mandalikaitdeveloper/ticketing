import { Link, useRouter } from "@tanstack/react-router";
import { AlertTriangle } from "lucide-react";
import { RouteError } from "@/components/route-error";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ApiClientError } from "@/lib/api";
import { isNotFound } from "@/lib/detail-page";

type Props = { error: unknown; reset?: () => void };

function LoadFailure({ onRetry }: { onRetry: () => void }) {
    return (
        <Alert variant="destructive">
            <AlertTriangle aria-hidden="true" />
            <AlertTitle>Gudang Gagal Dimuat</AlertTitle>
            <AlertDescription>
                <p>Data gudang belum dapat dimuat. Coba lagi dalam beberapa saat.</p>
                <Button variant="outline" size="sm" onClick={onRetry}>
                    Coba Lagi
                </Button>
            </AlertDescription>
        </Alert>
    );
}

// The shared RouteError knows only 403. A 401 reaches it as a fixed 403, so the original message never shows.
const ACCESS_DENIED = new ApiClientError(403, "Forbidden");

function isAccessDenied(error: unknown): boolean {
    return error instanceof ApiClientError && (error.status === 401 || error.status === 403);
}

function useRetry(reset?: () => void) {
    const router = useRouter();
    return () => {
        void router.invalidate();
        reset?.();
    };
}

/**
 * Route error of the Gudang list. A 401 or 403 uses the shared RouteError (Akses Ditolak, no retry).
 * Every other error shows a fixed Indonesian text with Coba Lagi and never the error message (FS06).
 */
export function WarehouseListRouteError({ error, reset }: Props) {
    const retry = useRetry(reset);
    if (isAccessDenied(error)) return <RouteError error={ACCESS_DENIED} />;
    return (
        <div className="flex w-full flex-col gap-5">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">Gudang</h1>
            <LoadFailure onRetry={retry} />
        </div>
    );
}

/**
 * Route error of the Gudang detail. A 401 or 403 is Akses Ditolak. A 404 or a 422 (invalid slug) is
 * Gudang Tidak Ditemukan with Kembali ke Daftar (AC17). Every other error shows Gudang Gagal
 * Dimuat with Coba Lagi (AC22).
 */
export function WarehouseDetailRouteError({ error, reset }: Props) {
    const retry = useRetry(reset);
    if (isAccessDenied(error)) return <RouteError error={ACCESS_DENIED} />;
    if (isNotFound(error)) {
        return (
            <div className="flex flex-col items-center gap-3 py-12 text-center">
                <h1 className="text-lg font-bold tracking-tight text-foreground">Gudang Tidak Ditemukan</h1>
                <Button asChild variant="outline" size="sm">
                    <Link to="/warehouse">Kembali ke Daftar</Link>
                </Button>
            </div>
        );
    }
    return (
        <div className="flex w-full flex-col gap-5">
            <div>
                <Button asChild variant="ghost" size="sm">
                    <Link to="/warehouse">Kembali ke Daftar</Link>
                </Button>
            </div>
            <LoadFailure onRetry={retry} />
        </div>
    );
}
