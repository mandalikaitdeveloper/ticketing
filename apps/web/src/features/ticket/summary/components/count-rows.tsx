import type { ReactNode } from "react";
import { barPercent } from "../summary.utils";

export interface CountRowItem {
    key: string;
    label: ReactNode;
    count: number;
}

/** Label, number as text, and a thin bar. The bar only helps the eye; the number is the value. */
export function CountRows({ items, total }: { items: readonly CountRowItem[]; total: number }) {
    return (
        <ul className="flex flex-col gap-2">
            {items.map((item) => {
                const percent = barPercent(item.count, total);
                return (
                    <li key={item.key} className="flex flex-col gap-1">
                        <div className="flex items-center justify-between gap-2 text-sm">
                            <span className="min-w-0 truncate">{item.label}</span>
                            <span className="font-semibold tabular-nums">{item.count}</span>
                        </div>
                        {percent !== null && (
                            <div aria-hidden="true" className="h-1.5 w-full rounded-full bg-muted">
                                <div className="h-full rounded-full bg-primary" style={{ width: `${percent}%` }} />
                            </div>
                        )}
                    </li>
                );
            })}
        </ul>
    );
}
