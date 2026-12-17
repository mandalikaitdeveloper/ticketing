import type { ReactNode } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { formatDataTime } from "../../dashboard/dashboard.utils";

export interface CardQuery<T> {
    data: T | undefined;
    isError: boolean;
    isFetching: boolean;
    refetch: () => unknown;
}

/**
 * One dashboard card with its own loading, error, and data-time states (ui.md → States).
 * A failed load shows the Alert inside this card only; the other cards keep their data.
 */
export function CardShell<T extends { generated_at: Date }>({
    label, query, className, children, showTime = true,
}: {
    label: string;
    query: CardQuery<T>;
    className?: string;
    showTime?: boolean;
    children: (data: T) => ReactNode;
}) {
    const { data } = query;
    return (
        <section aria-label={label} className={cn("flex flex-col gap-3 rounded-xl border bg-card p-4", className)}>
            {data !== undefined ? (
                <>
                    {children(data)}
                    {showTime && <p className="text-xs text-muted-foreground">{formatDataTime(data.generated_at)}</p>}
                </>
            ) : query.isError ? (
                <>
                    <h2 className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">{label}</h2>
                    <Alert variant="destructive">
                        <AlertDescription>
                            <p>Data tidak dapat dimuat.</p>
                            <Button type="button" variant="outline" size="sm" disabled={query.isFetching} onClick={() => void query.refetch()}>
                                Coba Lagi
                            </Button>
                        </AlertDescription>
                    </Alert>
                </>
            ) : (
                <>
                    <h2 className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">{label}</h2>
                    <div data-testid="card-skeleton" className="space-y-2">
                        <Skeleton className="h-5 w-2/3" />
                        <Skeleton className="h-5 w-full" />
                        <Skeleton className="h-5 w-full" />
                    </div>
                </>
            )}
        </section>
    );
}

export function CardHeading({ label, aside }: { label: string; aside?: ReactNode }) {
    return (
        <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">{label}</h2>
            {aside && <span className="text-xs font-semibold tabular-nums text-foreground">{aside}</span>}
        </div>
    );
}
