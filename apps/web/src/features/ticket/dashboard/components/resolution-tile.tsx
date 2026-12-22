import type { ResponseTicketResolutionTimeDTO } from "@ticketing/shared/ticket/summary/summary.schema";
import { CardHeading, CardShell, type CardQuery } from "../../summary/components/card-shell";
import { formatAverage } from "../dashboard.utils";

/** KPI tile: the overall resolution average of S7 (BR19). */
export function ResolutionTile({ query }: { query: CardQuery<ResponseTicketResolutionTimeDTO> }) {
    return (
        <CardShell label="RATA-RATA WAKTU SELESAI" query={query}>
            {(data) => (
                <>
                    <CardHeading label="RATA-RATA WAKTU SELESAI" />
                    <p className="text-2xl font-bold tracking-tight">{formatAverage(data.overall.average_minutes)}</p>
                    <p className="text-xs text-muted-foreground">
                        Dari {data.overall.ticket_count} tiket selesai, 30 hari terakhir. Waktu menunggu pemohon tidak dihitung.
                    </p>
                </>
            )}
        </CardShell>
    );
}
