import { useRouter } from "@tanstack/react-router";
import { AlertTriangle } from "lucide-react";
import { RouteError } from "@/components/route-error";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ApiClientError } from "@/lib/api";

type Props = { error: unknown; reset?: () => void };

// The shared RouteError knows only 403. A 401 reaches it as a fixed 403, so the original message never shows.
const ACCESS_DENIED = new ApiClientError(403, "Forbidden");

/**
 * Route error of FG Grouping. A 401 or 403 uses the shared RouteError (Akses Ditolak, no retry).
 * Every other error shows a fixed Indonesian text with Coba Lagi and never the error message (FS06).
 */
export function FgGroupingRouteError({ error, reset }: Props) {
    const router = useRouter();
    if (error instanceof ApiClientError && (error.status === 401 || error.status === 403)) {
        return <RouteError error={ACCESS_DENIED} />;
    }
    const retry = () => {
        void router.invalidate();
        reset?.();
    };
    return (
        <div className="flex w-full flex-col gap-5">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">FG Grouping</h1>
            <Alert variant="destructive">
                <AlertTriangle aria-hidden="true" />
                <AlertTitle>Grup FG Gagal Dimuat</AlertTitle>
                <AlertDescription>
                    <p>Data grup FG belum dapat dimuat. Coba lagi dalam beberapa saat.</p>
                    <Button variant="outline" size="sm" onClick={retry}>
                        Coba Lagi
                    </Button>
                </AlertDescription>
            </Alert>
        </div>
    );
}
