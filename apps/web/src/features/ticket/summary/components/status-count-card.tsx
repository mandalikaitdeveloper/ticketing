import type { ResponseTicketStatusCountsDTO } from "@ticketing/shared/ticket/summary/summary.schema";
import { TICKET_STATUS_LABELS } from "../../ticket.labels";
import { CardHeading, CardShell, type CardQuery } from "./card-shell";
import { CountRows } from "./count-rows";

const LABEL = "Jumlah per Status";

export function StatusCountCard({ query }: { query: CardQuery<ResponseTicketStatusCountsDTO> }) {
    return (
        <CardShell label={LABEL} query={query}>
            {(data) => (
                <>
                    <CardHeading label={LABEL} aside={`Total ${data.total}`} />
                    <CountRows
                        total={data.total}
                        items={data.items.map((item) => ({ key: item.status, label: TICKET_STATUS_LABELS[item.status], count: item.count }))}
                    />
                </>
            )}
        </CardShell>
    );
}
