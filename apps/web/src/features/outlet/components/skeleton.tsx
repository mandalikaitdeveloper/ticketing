import { Skeleton } from "@/components/ui/skeleton";
import { TableSkeleton } from "@/components/ui/usage/table.skeleton";

/** Table skeleton of the list: the shared one, so the loading rows match the DataTable. */
export function OutletListSkeleton() {
    return <TableSkeleton />;
}

/** Header and key-fact skeleton of the detail. */
export function OutletDetailSkeleton() {
    return (
        <div aria-hidden="true" className="flex w-full flex-col gap-5">
            <Skeleton className="h-8 w-1/3" />
            <Skeleton className="h-5 w-1/2" />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
                {Array.from({ length: 5 }).map((_, index) => (
                    <Skeleton key={index} className="h-16 w-full" />
                ))}
            </div>
        </div>
    );
}
