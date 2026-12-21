import { Bar, BarChart, LabelList, XAxis, YAxis } from "recharts";
import { Badge } from "@/components/ui/badge";
import { type ChartConfig, ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import { axisMax, type ChartRow } from "../dashboard.charts";

const ROW_HEIGHT = 36;
const CONFIG = { value: { label: "Jumlah", color: "var(--primary)" } } satisfies ChartConfig;

/**
 * Horizontal bars on one baseline (BR17). An HTML label list of fixed row height stands beside a
 * hidden-axis bar chart of the same row height, so a label can hold a real Badge. The value text sits at
 * the bar end and in the tooltip. The `sr-only` list repeats every row as text, so no value depends on
 * the SVG or on color; the visual label list is hidden from assistive technology to avoid a double read.
 */
export function RowsBarChart({ rows, name, textWidth = 40 }: {
    rows: readonly ChartRow[];
    name: string;
    textWidth?: number;
}) {
    const max = axisMax(rows.map((row) => row.value));
    return (
        <>
            <div className="flex items-start gap-3">
                <ul aria-hidden="true" className="w-2/5 shrink-0">
                    {rows.map((row) => (
                        <li key={row.key} className="flex items-center gap-2 overflow-hidden text-sm" style={{ height: ROW_HEIGHT }}>
                            <span className="truncate">{row.label}</span>
                            {row.inactive && <Badge variant="secondary" className="shrink-0">Nonaktif</Badge>}
                        </li>
                    ))}
                </ul>
                <ChartContainer config={CONFIG} className="aspect-auto min-w-0 flex-1 justify-start" style={{ height: rows.length * ROW_HEIGHT }}>
                    <BarChart
                        accessibilityLayer
                        data={rows}
                        layout="vertical"
                        margin={{ top: 0, right: textWidth, bottom: 0, left: 0 }}
                        barCategoryGap={0}
                    >
                        <XAxis type="number" hide domain={[0, max || 1]} />
                        <YAxis type="category" dataKey="label" hide />
                        <ChartTooltip
                            cursor={false}
                            content={<ChartTooltipContent formatter={(_value, _name, item) => String(item.payload?.valueText ?? "")} />}
                        />
                        <Bar dataKey="value" fill="var(--color-value)" radius={3} barSize={14} isAnimationActive={false}>
                            <LabelList dataKey="valueText" position="right" fill="var(--foreground)" fontSize={12} />
                        </Bar>
                    </BarChart>
                </ChartContainer>
            </div>
            <ul className="sr-only" aria-label={name}>
                {rows.map((row) => (
                    <li key={row.key}>{row.label}{row.inactive ? " Nonaktif" : ""}: {row.valueText}</li>
                ))}
            </ul>
        </>
    );
}
