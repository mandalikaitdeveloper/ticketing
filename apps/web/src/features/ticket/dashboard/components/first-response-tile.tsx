import type { ResponseTicketDashboardFirstResponseDTO } from "@ticketing/shared/ticket/dashboard/dashboard.schema";
import { CardHeading, CardShell, type CardQuery } from "../../summary/components/card-shell";
import { formatAverage } from "../dashboard.utils";

export function FirstResponseTile({ query }: { query: CardQuery<ResponseTicketDashboardFirstResponseDTO> }) {
    return (
        <CardShell label="Rata-rata Respons Pertama" query={query}>
            {(data) => (
                <>
                    <CardHeading label="RATA-RATA RESPONS PERTAMA" />
                    <p className="text-3xl font-bold tracking-tight">{formatAverage(data.average_minutes)}</p>
                    <p className="text-xs text-muted-foreground">
                        Dari {data.ticket_count} tiket, 30 hari terakhir. Dihitung sejak penugasan pertama.
                    </p>
                </>
            )}
        </CardShell>
    );
}
