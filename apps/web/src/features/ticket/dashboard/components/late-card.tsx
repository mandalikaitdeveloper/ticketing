import { Link } from "@tanstack/react-router";
import type { ResponseTicketDashboardLateDTO } from "@ticketing/shared/ticket/dashboard/dashboard.schema";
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
                    <p className="text-3xl font-bold tabular-nums">{data.count}</p>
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
                                        className="flex items-center justify-between gap-3 py-2 hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring"
                                    >
                                        <span className="min-w-0">
                                            <span className="block font-bold">{ticketNumber(item.number)}</span>
                                            <span className="block truncate text-sm text-muted-foreground">{item.title}</span>
                                        </span>
                                        <span className="shrink-0 text-right text-xs">
                                            <span className="block">{item.assignee.name}</span>
                                            <span className="block text-muted-foreground">{formatTargetTime(item.target_at)}</span>
                                            <span className="block font-semibold text-destructive">{formatDuration(item.late_minutes)}</span>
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
