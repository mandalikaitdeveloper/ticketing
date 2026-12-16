import { useNavigate, useRouter } from "@tanstack/react-router";
import { AlertTriangle } from "lucide-react";
import { RouteError } from "@/components/route-error";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ApiClientError } from "@/lib/api";
import { firstPageSearch, isInvalidSearch } from "../finished-goods.utils";

type Props = { error: unknown; reset?: () => void };

/**
 * Route error of Daftar Produk. An invalid URL search (page, take, search, or a filter) offers
 * Halaman Pertama with every valid criterion kept. A 403 uses the shared
 * RouteError (Akses Ditolak, no retry). Every other error shows a fixed Indonesian text with
 * Coba Lagi and never the error message.
 */
export function FinishedGoodsRouteError({ error, reset }: Props) {
    const router = useRouter();
    const navigate = useNavigate();

    if (isInvalidSearch(error)) {
        const goFirst = () => {
            // Keep the valid criteria. The URL search that failed is the router's current location.
            void navigate({ to: "/finished-goods", search: firstPageSearch(router.state.location.search) });
        };
        return (
            <div className="flex w-full flex-col gap-5">
                <h1 className="text-2xl font-bold tracking-tight text-foreground">Daftar Produk</h1>
                <Alert variant="destructive">
                    <AlertTriangle aria-hidden="true" />
                    <AlertTitle>Halaman Tidak Valid</AlertTitle>
                    <AlertDescription>
                        <p>Halaman ini tidak dikenali. Kembali ke halaman pertama untuk melanjutkan.</p>
                        <Button variant="outline" size="sm" onClick={goFirst}>
                            Halaman Pertama
                        </Button>
                    </AlertDescription>
                </Alert>
            </div>
        );
    }

    if (error instanceof ApiClientError && error.status === 403) return <RouteError error={error} />;

    // Fixed text only: backend and router error text never reaches the screen (FS06).
    const retry = () => {
        void router.invalidate();
        reset?.();
    };
    return (
        <div className="flex w-full flex-col gap-5">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">Daftar Produk</h1>
            <Alert variant="destructive">
                <AlertTriangle aria-hidden="true" />
                <AlertTitle>Produk Gagal Dimuat</AlertTitle>
                <AlertDescription>
                    <p>Katalog produk belum dapat dimuat. Coba lagi dalam beberapa saat.</p>
                    <Button variant="outline" size="sm" onClick={retry}>
                        Coba Lagi
                    </Button>
                </AlertDescription>
            </Alert>
        </div>
    );
}
