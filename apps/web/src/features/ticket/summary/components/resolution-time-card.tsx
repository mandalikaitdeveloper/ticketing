import type { ResponseTicketResolutionTimeDTO } from "@ticketing/shared/ticket/summary/summary.schema";
import { formatAverage } from "../../dashboard/dashboard.utils";
import { TICKET_PRIORITY_LABELS } from "../../ticket.labels";
import { CardHeading, CardShell, type CardQuery } from "./card-shell";

const LABEL = "Rata-rata Waktu Selesai";

export function ResolutionTimeCard({ query }: { query: CardQuery<ResponseTicketResolutionTimeDTO> }) {
    return (
        <CardShell label={LABEL} query={query}>
            {(data) => (
                <>
                    <CardHeading label={LABEL} />
                    <p className="text-2xl font-bold tracking-tight">{formatAverage(data.overall.average_minutes)}</p>
                    <p className="text-xs text-muted-foreground">
                        Dari {data.overall.ticket_count} tiket selesai, 30 hari terakhir. Waktu menunggu pemohon tidak dihitung.
                    </p>
                    <ul className="flex flex-col gap-1.5 text-sm">
                        {data.by_priority.map((row) => (
                            <li key={row.priority} className="flex items-baseline justify-between gap-2">
                                <span>{TICKET_PRIORITY_LABELS[row.priority]}</span>
                                <span className="text-right tabular-nums">
                                    {formatAverage(row.average_minutes)}
                                    {row.average_minutes !== null && (
                                        <span className="text-xs text-muted-foreground"> ({row.ticket_count} tiket)</span>
                                    )}
                                </span>
                            </li>
                        ))}
                    </ul>
                </>
            )}
        </CardShell>
    );
}
