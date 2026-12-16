import { Link } from "@tanstack/react-router";
import { MapPin } from "lucide-react";
import type { ResponseWarehouseDTO } from "@ticketing/shared/warehouse/warehouse.schema";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { formatWib } from "@/lib/utils";
import { WAREHOUSE_TYPE_LABELS } from "../warehouse.labels";
import { formatCoordinates } from "@/lib/detail-page";

function WarehouseCard({ warehouse }: { warehouse: ResponseWarehouseDTO }) {
    return (
        <Card className="h-full min-w-0 gap-3 px-4 shadow-none">
            <div className="flex min-w-0 flex-col gap-2">
                <div className="flex min-w-0 flex-col gap-0.5">
                    <h3 className="truncate text-sm font-bold text-foreground">{warehouse.name}</h3>
                    <p className="truncate text-xs text-muted-foreground">{warehouse.slug}</p>
                </div>
                <div className="flex flex-wrap justify-start gap-1">
                    {warehouse.type.map((type) => (
                        <Badge key={type} variant="outline">
                            {WAREHOUSE_TYPE_LABELS[type]}
                        </Badge>
                    ))}
                </div>
            </div>
            <div className="flex min-h-8 items-start gap-1.5 text-xs text-muted-foreground">
                <MapPin aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
                <p className="line-clamp-2">{warehouse.address ?? "-"}</p>
            </div>
            <div className="mt-auto flex items-center justify-between gap-2 border-t border-border pt-3 text-xs text-muted-foreground">
                <span className="truncate tabular-nums">{formatCoordinates(warehouse.latitude, warehouse.longitude)}</span>
                <Tooltip>
                    <TooltipTrigger asChild>
                        <span tabIndex={0} className="shrink-0 tabular-nums">
                            {formatWib(warehouse.updated_at)}
                        </span>
                    </TooltipTrigger>
                    <TooltipContent>Diperbarui</TooltipContent>
                </Tooltip>
            </div>
            <Button asChild variant="outline" size="sm" className="self-start">
                {/* No preload: a hover would send one detail read per card to the API and to ERP. */}
                <Link to="/warehouse/$slug" params={{ slug: warehouse.slug }} preload={false}>
                    Detail
                </Link>
            </Button>
        </Card>
    );
}

/** Result of the list: 1 column on a phone, 2 from `sm`, 3 from `xl`. The slug is the stable key. */
export function WarehouseCardGrid({ items }: { items: readonly ResponseWarehouseDTO[] }) {
    return (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {items.map((warehouse) => (
                <WarehouseCard key={warehouse.slug} warehouse={warehouse} />
            ))}
        </div>
    );
}
