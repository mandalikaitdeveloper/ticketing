import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

/** Loading: a skeleton in the calendar region only; the title and the filter row stay (DS-M04). */
export function CalendarSkeleton() {
    return (
        <div role="status" aria-label="Memuat kalender" aria-busy="true" className="grid gap-1">
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-96 w-full" />
        </div>
    );
}

export function CalendarEmpty({ hasFilter, onReset }: { hasFilter: boolean; onReset: () => void }) {
    return (
        <div className="flex flex-col items-center gap-3 rounded-md border bg-card p-6 text-center text-sm text-muted-foreground">
            <p className="font-semibold text-foreground">{hasFilter ? "Pekerjaan tidak ditemukan" : "Belum ada pekerjaan IT"}</p>
            <p>{hasFilter ? "Ubah atau atur ulang filter." : "Tiket yang dijadwalkan pada periode ini muncul di sini."}</p>
            {hasFilter ? (
                <Button type="button" variant="outline" size="sm" onClick={onReset}>
                    Atur Ulang
                </Button>
            ) : null}
        </div>
    );
}

export function CalendarError({ onRetry }: { onRetry: () => void }) {
    return (
        <Alert variant="destructive">
            <AlertDescription className="flex flex-wrap items-center gap-3">
                <span>Kalender belum dapat dimuat. Periksa koneksi, lalu coba lagi.</span>
                <Button type="button" variant="outline" size="sm" onClick={onRetry}>
                    Coba Lagi
                </Button>
            </AlertDescription>
        </Alert>
    );
}

export function CalendarTooMany() {
    return (
        <Alert>
            <AlertDescription>Terlalu banyak pekerjaan pada periode ini. Pilih tampilan Minggu atau saring per staf.</AlertDescription>
        </Alert>
    );
}
