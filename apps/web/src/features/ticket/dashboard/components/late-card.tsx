import { Link } from "@tanstack/react-router";
import type { ResponseTicketDashboardLateDTO } from "@ticketing/shared/ticket/dashboard/dashboard.schema";
import { cn } from "@/lib/utils";
import { CardHeading, CardShell, type CardQuery } from "../../summary/components/card-shell";
import { ticketNumber } from "../../ticket.labels";
import { formatDuration, formatTargetTime } from "../dashboard.utils";

type LateQuery = CardQuery<ResponseTicketDashboardLateDTO>;

export function LateTile({ query }: { query: LateQuery }) {
    return (
        <CardShell label="LEWAT TARGET" query={query} showTime={false}>
            {(data) => (
                <>
                    <CardHeading label="LEWAT TARGET" />
                    <p className={cn("text-3xl font-bold tabular-nums", data.count > 0 ? "text-destructive" : "text-foreground")}>{data.count}</p>
                    <p className="text-xs text-muted-foreground">Tiket Baru atau Diproses yang melewati target.</p>
                </>
            )}
        </CardShell>
    );
}

export function LateList({ query }: { query: LateQuery }) {
    return (
        <CardShell label="Lewat Target" query={query} className="lg:col-span-2">
            {(data) => (
                <>
                    <div className="flex items-baseline justify-between gap-2">
                        <h2 className="text-sm font-semibold">Lewat Target</h2>
                        <span className="text-xs text-muted-foreground">5 terlama</span>
                    </div>
                    {data.items.length === 0 ? (
                        <div>
                            <p className="font-semibold">Tidak ada tiket lewat target.</p>
                            <p className="text-sm text-muted-foreground">Semua tiket Baru dan Diproses masih dalam target.</p>
                        </div>
                    ) : (
                        <ul className="divide-y">
                            {data.items.map((item) => (
                                <li key={item.number}>
                                    <Link
                                        to="/ticket/$number"
                                        params={{ number: String(item.number) }}
                                        className="grid gap-1 px-2 py-3 hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring"
                                    >
                                        <span className="flex items-baseline justify-between gap-3">
                                            <span className="font-bold">{ticketNumber(item.number)}</span>
                                            <span className="shrink-0 text-base font-bold tabular-nums text-destructive">
                                                Lewat {formatDuration(item.late_minutes)}
                                            </span>
                                        </span>
                                        <span className="block truncate text-sm font-medium">{item.title}</span>
                                        <span className="flex flex-wrap items-baseline justify-between gap-x-3 text-xs text-muted-foreground">
                                            <span>{item.assignee.name}</span>
                                            <span>{formatTargetTime(item.target_at)}</span>
                                        </span>
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    )}
                    {data.count > 0 && (
                        <Link to="/ticket/assignment" search={{ view: "assigned" }} className="text-sm font-medium text-primary hover:underline">
                            Lihat antrean
                        </Link>
                    )}
                </>
            )}
        </CardShell>
    );
}
