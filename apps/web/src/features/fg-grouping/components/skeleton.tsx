import { Skeleton } from "@/components/ui/skeleton";

const ROW_COUNT = 8;

/** Grouped table skeleton: a header row and section rows in the four columns of the result. */
export function FgGroupingListSkeleton() {
    return (
        <div aria-hidden="true" className="w-full space-y-3 rounded border p-4">
            <Skeleton className="h-4 w-full" />
            {Array.from({ length: ROW_COUNT }).map((_, index) => (
                <Skeleton key={index} className={index % 4 === 0 ? "h-6 w-1/3" : "h-4 w-full"} />
            ))}
        </div>
    );
}
