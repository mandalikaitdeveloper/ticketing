import type { ResponseTicketPriorityCountsDTO } from "@ticketing/shared/ticket/summary/summary.schema";
import { TICKET_PRIORITY_LABELS } from "../../ticket.labels";
import { CardHeading, CardShell, type CardQuery } from "./card-shell";
import { CountRows } from "./count-rows";

const LABEL = "Jumlah per Prioritas";
export const NO_PRIORITY_LABEL = "Belum Ditetapkan";

export function PriorityCountCard({ query }: { query: CardQuery<ResponseTicketPriorityCountsDTO> }) {
    return (
        <CardShell label={LABEL} query={query}>
            {(data) => (
                <>
                    <CardHeading label={LABEL} aside={`Total ${data.total}`} />
                    <CountRows
                        total={data.total}
                        items={data.items.map((item) => ({
                            key: item.priority ?? "none",
                            label: item.priority === null ? NO_PRIORITY_LABEL : TICKET_PRIORITY_LABELS[item.priority],
                            count: item.count,
                        }))}
                    />
                </>
            )}
        </CardShell>
    );
}
