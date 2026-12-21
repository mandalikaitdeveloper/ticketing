import * as React from "react";
import * as RechartsPrimitive from "recharts";
import type { LegendPayload } from "recharts";

import { cn } from "@/lib/utils";

/**
 * shadcn/ui Chart for Recharts 3. Colors come from CSS variables named in the config (DS-C01).
 * Changes from the shadcn source: no dark theme (light only) and no injected `<style>` block; the
 * `--color-<key>` variables go on the container through the `style` prop.
 */

export type ChartConfig = {
    [key: string]: {
        label?: React.ReactNode;
        icon?: React.ComponentType;
        color?: string;
    };
};

type ChartContextProps = { config: ChartConfig };

const ChartContext = React.createContext<ChartContextProps | null>(null);

function useChart() {
    const context = React.useContext(ChartContext);
    if (!context) throw new Error("useChart must be used within a <ChartContainer />");
    return context;
}

function ChartContainer({
    id,
    className,
    children,
    config,
    style,
    ...props
}: React.ComponentProps<"div"> & {
    config: ChartConfig;
    children: React.ComponentProps<typeof RechartsPrimitive.ResponsiveContainer>["children"];
}) {
    const uniqueId = React.useId();
    const chartId = `chart-${id ?? uniqueId.replace(/:/g, "")}`;
    const colorVariables = Object.fromEntries(
        Object.entries(config).flatMap(([key, item]) => (item.color ? [[`--color-${key}`, item.color]] : [])),
    );

    return (
        <ChartContext.Provider value={{ config }}>
            <div
                data-slot="chart"
                data-chart={chartId}
                className={cn(
                    "flex aspect-video justify-center text-xs [&_.recharts-cartesian-axis-tick_text]:fill-muted-foreground [&_.recharts-dot[stroke='transparent']]:stroke-transparent [&_.recharts-layer]:outline-hidden [&_.recharts-sector]:outline-hidden [&_.recharts-surface]:outline-hidden",
                    className,
                )}
                style={{ ...colorVariables, ...style }}
                {...props}
            >
                <RechartsPrimitive.ResponsiveContainer>{children}</RechartsPrimitive.ResponsiveContainer>
            </div>
        </ChartContext.Provider>
    );
}

const ChartTooltip = RechartsPrimitive.Tooltip;

type TooltipItem = {
    dataKey?: string | number;
    name?: string | number;
    value?: unknown;
    color?: string;
    payload?: Record<string, unknown>;
};

function ChartTooltipContent({
    active,
    payload,
    className,
    hideLabel = false,
    label,
    labelFormatter,
    formatter,
}: React.ComponentProps<"div"> & {
    active?: boolean;
    payload?: readonly TooltipItem[];
    label?: React.ReactNode;
    hideLabel?: boolean;
    labelFormatter?: (label: React.ReactNode, payload: readonly TooltipItem[]) => React.ReactNode;
    formatter?: (value: unknown, name: string, item: TooltipItem) => React.ReactNode;
}) {
    const { config } = useChart();

    if (!active || !payload?.length) return null;

    const first = payload[0];
    const heading = hideLabel
        ? null
        : (labelFormatter ? labelFormatter(label, payload) : (label ?? (first?.payload?.label as React.ReactNode)));

    return (
        <div
            className={cn(
                "grid min-w-32 items-start gap-1.5 rounded-md border border-border bg-popover px-2.5 py-1.5 text-xs text-popover-foreground shadow-xl",
                className,
            )}
        >
            {heading ? <div className="font-medium">{heading}</div> : null}
            <div className="grid gap-1.5">
                {payload.map((item) => {
                    const key = String(item.dataKey ?? item.name ?? "value");
                    const itemConfig = config[key];
                    const name = itemConfig?.label ?? item.name;
                    return (
                        <div key={key} className="flex w-full items-center gap-2">
                            <div
                                className="h-2.5 w-2.5 shrink-0 rounded-[2px]"
                                style={{ backgroundColor: item.color }}
                                aria-hidden="true"
                            />
                            <div className="flex flex-1 items-center justify-between gap-4 leading-none">
                                <span className="text-muted-foreground">{name}</span>
                                <span className="font-mono font-medium tabular-nums text-foreground">
                                    {formatter ? formatter(item.value, String(item.name ?? key), item) : String(item.value ?? "")}
                                </span>
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
}

const ChartLegend = RechartsPrimitive.Legend;

function ChartLegendContent({
    className,
    payload,
}: React.ComponentProps<"div"> & {
    payload?: readonly LegendPayload[];
}) {
    const { config } = useChart();

    if (!payload?.length) return null;

    return (
        <div className={cn("flex items-center justify-center gap-4", className)}>
            {payload
                .filter((item) => item.type !== "none")
                .map((item) => {
                    const key = String(item.dataKey ?? item.value ?? "value");
                    const itemConfig = config[key];
                    return (
                        <div key={key} className="flex items-center gap-1.5">
                            <div
                                className="h-2 w-2 shrink-0 rounded-[2px]"
                                style={{ backgroundColor: item.color }}
                                aria-hidden="true"
                            />
                            {itemConfig?.label}
                        </div>
                    );
                })}
        </div>
    );
}

export { ChartContainer, ChartTooltip, ChartTooltipContent, ChartLegend, ChartLegendContent };
