import { Bar, BarChart, XAxis, YAxis } from "recharts";
import { Badge } from "@/components/ui/badge";
import { type ChartConfig, ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import { axisMax, type ChartRow } from "../dashboard.charts";

const ROW_HEIGHT = 40;
/** A badge stands under the label, so every row of a chart with a badge gets the taller height and the bars stay aligned. */
const ROW_HEIGHT_WITH_BADGE = 60;
const CONFIG = { value: { label: "Jumlah", color: "var(--primary)" } } satisfies ChartConfig;

/**
 * Horizontal bars on one baseline (BR17). Each row has three columns of the same row height: the label
 * (HTML, wraps to two lines, holds a real Badge), the bar area, and the value text (HTML, one line).
 * The `sr-only` list repeats every row as text, so no value depends on the SVG or on color; the visual
 * label and value columns are hidden from assistive technology to avoid a double read.
 */
export function RowsBarChart({ rows, name }: { rows: readonly ChartRow[]; name: string }) {
    const max = axisMax(rows.map((row) => row.value));
    const rowHeight = rows.some((row) => row.inactive) ? ROW_HEIGHT_WITH_BADGE : ROW_HEIGHT;
    return (
        <>
            <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)_auto] items-start gap-x-3">
                <ul aria-hidden="true">
                    {rows.map((row) => (
                        <li key={row.key} className="flex flex-col items-start justify-center gap-1 overflow-hidden text-sm leading-4" style={{ height: rowHeight }}>
                            <span className="line-clamp-2 min-w-0 max-w-full break-words">{row.label}</span>
                            {row.inactive && <Badge variant="secondary" className="shrink-0">Nonaktif</Badge>}
                        </li>
                    ))}
                </ul>
                <ChartContainer config={CONFIG} className="aspect-auto min-w-0 justify-start" style={{ height: rows.length * rowHeight }}>
                    <BarChart
                        accessibilityLayer
                        data={rows}
                        layout="vertical"
                        margin={{ top: 0, right: 0, bottom: 0, left: 0 }}
                        barCategoryGap={0}
                    >
                        <XAxis type="number" hide domain={[0, max || 1]} />
                        <YAxis type="category" dataKey="label" hide />
                        <ChartTooltip
                            cursor={false}
                            content={<ChartTooltipContent formatter={(_value, _name, item) => String(item.payload?.valueText ?? "")} />}
                        />
                        <Bar dataKey="value" fill="var(--color-value)" radius={3} barSize={14} isAnimationActive={false} />
                    </BarChart>
                </ChartContainer>
                <ul aria-hidden="true" className="text-right">
                    {rows.map((row) => (
                        <li key={row.key} className="flex items-center justify-end whitespace-nowrap text-sm font-semibold tabular-nums" style={{ height: rowHeight }}>
                            {row.valueText}
                        </li>
                    ))}
                </ul>
            </div>
            <ul className="sr-only" aria-label={name}>
                {rows.map((row) => (
                    <li key={row.key}>{row.label}{row.inactive ? " Nonaktif" : ""}: {row.valueText}</li>
                ))}
            </ul>
        </>
    );
}
