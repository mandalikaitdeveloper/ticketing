import type { ResponseTicketCategoryCountsDTO, ResponseTicketPriorityCountsDTO, ResponseTicketResolutionTimeDTO, ResponseTicketStatusCountsDTO } from "@ticketing/shared/ticket/summary/summary.schema";
import { CardHeading, CardShell, type CardQuery } from "../../summary/components/card-shell";
import { categoryRows, priorityRows, resolutionRows, statusRows, type ChartRow } from "../dashboard.charts";
import { RowsBarChart } from "./rows-bar-chart";

interface ChartCardProps<T extends { generated_at: Date }> {
    label: string;
    query: CardQuery<T>;
    rows: (data: T) => ChartRow[];
    aside?: (data: T) => string;
    emptyText?: string;
    textWidth?: number;
}

/** One chart card of band 3: heading, bars, data time, with its own loading and error states. */
function ChartCard<T extends { generated_at: Date }>({ label, query, rows, aside, emptyText, textWidth }: ChartCardProps<T>) {
    return (
        <CardShell label={label} query={query}>
            {(data) => {
                const chartRows = rows(data);
                return (
                    <>
                        <CardHeading label={label} aside={aside?.(data)} />
                        {chartRows.length === 0 ? (
                            <p className="text-sm text-muted-foreground">{emptyText ?? "Belum ada data"}</p>
                        ) : (
                            <RowsBarChart rows={chartRows} name={label} textWidth={textWidth} />
                        )}
                    </>
                );
            }}
        </CardShell>
    );
}

export function StatusChart({ query }: { query: CardQuery<ResponseTicketStatusCountsDTO> }) {
    return <ChartCard label="Jumlah per Status" query={query} rows={statusRows} aside={(data) => `Total ${data.total}`} />;
}

export function PriorityChart({ query }: { query: CardQuery<ResponseTicketPriorityCountsDTO> }) {
    return <ChartCard label="Jumlah per Prioritas" query={query} rows={priorityRows} aside={(data) => `Total ${data.total}`} />;
}

export function CategoryChart({ query }: { query: CardQuery<ResponseTicketCategoryCountsDTO> }) {
    return (
        <ChartCard
            label="Jumlah per Kategori" query={query} rows={categoryRows} aside={(data) => `Total ${data.total}`}
            emptyText="Belum ada kategori."
        />
    );
}

export function ResolutionChart({ query }: { query: CardQuery<ResponseTicketResolutionTimeDTO> }) {
    return <ChartCard label="Waktu Selesai per Prioritas" query={query} rows={resolutionRows} textWidth={120} />;
}
