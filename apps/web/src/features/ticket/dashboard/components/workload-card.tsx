import { Link } from "@tanstack/react-router";
import type { ResponseTicketDashboardWorkloadDTO } from "@ticketing/shared/ticket/dashboard/dashboard.schema";
import { Bar, BarChart, XAxis, YAxis } from "recharts";
import { Badge } from "@/components/ui/badge";
import { type ChartConfig, ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import { CardHeading, CardShell, type CardQuery } from "../../summary/components/card-shell";
import { axisMax, workloadRows } from "../dashboard.charts";

type WorkloadQuery = CardQuery<ResponseTicketDashboardWorkloadDTO>;

const ROW_HEIGHT = 56;
const CONFIG = {
    inTarget: { label: "Dalam target", color: "var(--primary)" },
    late: { label: "Lewat target", color: "var(--destructive)" },
} satisfies ChartConfig;

/** KPI tile: the sum of the open counts, with the number of IT Staff rows as its hint (BR19). */
export function OpenTile({ query }: { query: WorkloadQuery }) {
    return (
        <CardShell label="TIKET TERBUKA" query={query} showTime={false}>
            {(data) => {
                const open = data.items.reduce((sum, row) => sum + row.open_count, 0);
                const staff = data.items.filter((row) => row.is_it_staff).length;
                return (
                    <>
                        <CardHeading label="TIKET TERBUKA" />
                        <p className="text-3xl font-bold tabular-nums">{open}</p>
                        <p className="text-xs text-muted-foreground">{staff} Staf IT</p>
                    </>
                );
            }}
        </CardShell>
    );
}

/**
 * Stacked bars, one per person, in the answer order (BR18). The names and value texts are an HTML list
 * of fixed row height beside the chart, so every name is a real focusable link (AC35).
 */
export function WorkloadChart({ query }: { query: WorkloadQuery }) {
    return (
        <CardShell label="Beban Kerja Staf" query={query}>
            {(data) => {
                const rows = workloadRows(data);
                return (
                    <>
                        <CardHeading label="Beban Kerja Staf" />
                        {rows.length === 0 ? (
                            <div>
                                <p className="font-semibold">Belum ada Staf IT.</p>
                                <p className="text-sm text-muted-foreground">Staf IT tampil setelah masuk ke Ticketing dengan izin Staf IT.</p>
                            </div>
                        ) : (
                            <>
                                <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs" aria-label="Keterangan warna">
                                    <li className="flex items-center gap-1.5"><span aria-hidden="true" className="size-2 rounded-[2px] bg-primary" />Dalam target</li>
                                    <li className="flex items-center gap-1.5"><span aria-hidden="true" className="size-2 rounded-[2px] bg-destructive" />Lewat target</li>
                                </ul>
                                <div className="grid grid-cols-[fit-content(60%)_minmax(0,1fr)] items-start gap-x-3">
                                    <ul>
                                        {rows.map((row) => (
                                            <li key={row.id} className="flex flex-col justify-center gap-0.5 overflow-hidden" style={{ height: ROW_HEIGHT }}>
                                                <span className="flex items-center gap-2 leading-4">
                                                    <Link
                                                        to="/ticket/assignment"
                                                        search={{ view: "assigned", assignee_id: row.id }}
                                                        className="line-clamp-2 min-w-0 break-words text-sm font-medium text-primary hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                                                    >
                                                        {row.name}
                                                    </Link>
                                                    {!row.isItStaff && <Badge variant="secondary" className="shrink-0">Bukan Staf IT lagi</Badge>}
                                                </span>
                                                <span className="whitespace-nowrap text-xs tabular-nums text-muted-foreground">{row.valueText}</span>
                                            </li>
                                        ))}
                                    </ul>
                                    <ChartContainer config={CONFIG} className="aspect-auto min-w-0" style={{ height: rows.length * ROW_HEIGHT }}>
                                        <BarChart
                                            accessibilityLayer
                                            data={rows}
                                            layout="vertical"
                                            margin={{ top: 0, right: 0, bottom: 0, left: 0 }}
                                            barCategoryGap={0}
                                        >
                                            <XAxis type="number" hide domain={[0, axisMax(rows.map((row) => row.open)) || 1]} />
                                            <YAxis type="category" dataKey="name" hide />
                                            <ChartTooltip cursor={false} content={<ChartTooltipContent hideLabel={false} />} />
                                            <Bar dataKey="inTarget" stackId="open" fill="var(--color-inTarget)" barSize={14} isAnimationActive={false} />
                                            <Bar dataKey="late" stackId="open" fill="var(--color-late)" barSize={14} isAnimationActive={false} />
                                        </BarChart>
                                    </ChartContainer>
                                </div>
                            </>
                        )}
                    </>
                );
            }}
        </CardShell>
    );
}
