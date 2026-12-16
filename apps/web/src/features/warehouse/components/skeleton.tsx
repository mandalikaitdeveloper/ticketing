import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

const CARD_COUNT = 6;

/** Card grid skeleton of the list: six cards in the same 1/2/3 column grid as the result. */
export function WarehouseListSkeleton() {
    return (
        <div aria-hidden="true" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {Array.from({ length: CARD_COUNT }).map((_, index) => (
                <Card key={index} className="gap-3 px-4">
                    <Skeleton className="h-5 w-2/3" />
                    <Skeleton className="h-4 w-1/3" />
                    <Skeleton className="h-4 w-full" />
                    <Skeleton className="h-4 w-1/2" />
                    <Skeleton className="h-8 w-20" />
                </Card>
            ))}
        </div>
    );
}

/** Header and key-fact skeleton of the detail. */
export function WarehouseDetailSkeleton() {
    return (
        <div aria-hidden="true" className="flex w-full flex-col gap-5">
            <Skeleton className="h-8 w-1/3" />
            <Skeleton className="h-5 w-1/2" />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {Array.from({ length: 4 }).map((_, index) => (
                    <Skeleton key={index} className="h-16 w-full" />
                ))}
            </div>
        </div>
    );
}
