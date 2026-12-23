import { createContext, useContext, useEffect, useState } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useTooltipFocusReturn } from "@/components/ui/use-tooltip-focus-return";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { usePermissions } from "@/features/auth/use.permissions";
import { useTicketCounters } from "@/features/ticket/summary/use.summary";
import { counterAccessibleName, counterLabel } from "@/features/ticket/summary/summary.utils";
import { useNavigation } from "./use.navigation";
import { navigationTarget } from "./navigation-target";
import {
    COUNTER_PERMISSIONS,
    type SidebarCounterKey,
    type SidebarItemConfig,
    isActiveOnTarget,
    isPathActive,
    isSidebarLeafActive,
} from "./sidebar.config";

function branchIsActive(item: SidebarItemConfig, pathname: string, search: unknown): boolean {
    if (item.url && isPathActive(pathname, item.url)) return true;
    if (item.match?.some((m) => isPathActive(pathname, m))) return true;
    if (isActiveOnTarget(item, pathname, search)) return true;
    return item.items?.some((child) => branchIsActive(child, pathname, search)) ?? false;
}

const activeItemClass =
    "bg-sidebar-accent/15 text-sidebar-accent shadow-[inset_2px_0_0_var(--sidebar-accent)] font-semibold";
const idleItemClass =
    "text-sidebar-foreground/65 hover:bg-card/[0.04] hover:text-sidebar-foreground hover:translate-x-[2px]";

/** Counters of the viewer. A key that is missing or null shows no badge (ADR 0022 decision 2). */
type SidebarCounters = Partial<Record<SidebarCounterKey, number | null>>;
const CountersContext = createContext<SidebarCounters>({});

function CounterBadge({ label, collapsed }: { label: string; collapsed?: boolean }) {
    return (
        <Badge
            data-testid="counter-badge"
            aria-hidden="true"
            className={cn(
                "border-transparent bg-sidebar-accent text-sidebar tabular-nums",
                collapsed ? "absolute right-1 top-0.5 h-4 min-w-4 px-1 text-[10px] leading-none" : "ml-auto",
            )}
        >
            {label}
        </Badge>
    );
}

function LeafItem({
    item,
    pathname,
    depth,
    onNavigate,
    collapsed,
}: {
    item: SidebarItemConfig;
    pathname: string;
    depth: number;
    onNavigate?: () => void;
    collapsed?: boolean;
}) {
    const currentSearch = useRouterState({ select: (state) => state.location.search });
    const target = navigationTarget(item);
    if (!target) return null;
    const active = isSidebarLeafActive(item, pathname, currentSearch);
    const Icon = item.icon;
    const counters = useContext(CountersContext);
    const count = item.counter ? (counters[item.counter] ?? null) : null;
    const badge = counterLabel(count);

    const link = (
        <Link
            {...target}
            aria-current={active ? "page" : undefined}
            aria-label={badge !== null && count !== null && item.title ? counterAccessibleName(item.title, count) : collapsed ? item.title : undefined}
            onClick={onNavigate}
            className={cn(
                "group relative flex min-h-11 items-center gap-3 rounded-md px-3 py-3 lg:min-h-0 lg:py-2 text-[13px] transition-all duration-200 outline-none focus-visible:ring-2 focus-visible:ring-ring",
                depth > 0 && "text-[12px]",
                collapsed && "justify-center px-0",
                active ? activeItemClass : idleItemClass,
            )}
        >
            {Icon && (
                <Icon
                    aria-hidden="true"
                    className={cn(
                        "size-4 shrink-0 transition-transform",
                        active ? "text-sidebar-accent" : "group-hover:scale-110",
                    )}
                />
            )}
            {!collapsed && <span className="truncate">{item.title}</span>}
            {badge !== null && <CounterBadge label={badge} collapsed={collapsed} />}
        </Link>
    );
    return collapsed ? (
        <Tooltip>
            <TooltipTrigger asChild>{link}</TooltipTrigger>
            <TooltipContent side="right">{item.title}</TooltipContent>
        </Tooltip>
    ) : link;
}

function BranchItem({
    item,
    pathname,
    depth,
    onNavigate,
    collapsed,
}: {
    item: SidebarItemConfig;
    pathname: string;
    depth: number;
    onNavigate?: () => void;
    collapsed?: boolean;
}) {
    const currentSearch = useRouterState({ select: (state) => state.location.search });
    const active = branchIsActive(item, pathname, currentSearch);
    const [open, setOpen] = useState(active);
    const [flyoutOpen, setFlyoutOpen] = useState(false);
    const tip = useTooltipFocusReturn();
    const Icon = item.icon;

    useEffect(() => {
        if (active) setOpen(true);
    }, [active]);

    if (collapsed) {
        return (
            <Popover open={flyoutOpen} onOpenChange={setFlyoutOpen}>
                <Tooltip {...tip.tooltipProps}>
                <TooltipTrigger asChild {...tip.triggerProps}>
                <PopoverTrigger asChild>
                    <Button variant="ghost" size="icon"
                        type="button"
                        aria-label={item.title}
                        className={cn(
                            "group relative flex w-full items-center justify-center rounded-md py-2 text-[13px] transition-all duration-200",
                            active ? cn(activeItemClass, "hover:bg-sidebar-accent/10 hover:text-sidebar-accent") : idleItemClass,
                        )}
                    >
                        {Icon && <Icon aria-hidden="true" className={cn("size-4 shrink-0", active && "text-sidebar-accent")} />}
                    </Button>
                </PopoverTrigger>
                </TooltipTrigger>
                <TooltipContent side="right">{item.title}</TooltipContent>
                </Tooltip>
                <PopoverContent
                    onCloseAutoFocus={tip.markFocusReturn}
                    side="right"
                    align="start"
                    sideOffset={12}
                    aria-label={item.title}
                    className="max-h-[var(--radix-popover-content-available-height)] w-64 overflow-y-auto border-sidebar-border bg-sidebar p-2 text-sidebar-foreground"
                >
                    <p className="px-3 py-2 text-sm font-semibold">{item.title}</p>
                    <NavItems
                        items={item.items ?? []}
                        pathname={pathname}
                        depth={0}
                        onNavigate={() => {
                            setFlyoutOpen(false);
                            onNavigate?.();
                        }}
                    />
                </PopoverContent>
            </Popover>
        );
    }

    return (
        <Collapsible open={open} onOpenChange={setOpen}>
            <CollapsibleTrigger asChild>
            <Button variant="ghost"
                className={cn(
                    "group flex h-auto min-h-11 w-full items-center gap-3 rounded-md px-3 py-3 lg:min-h-0 lg:py-2 text-[13px] transition-all duration-200",
                    depth > 0 && "text-[12px]",
                    active ? "text-sidebar-accent hover:bg-card/[0.04] hover:text-sidebar-accent" : idleItemClass,
                )}
            >
                {Icon && <Icon aria-hidden="true" className={cn("size-4 shrink-0", active && "text-sidebar-accent")} />}
                <span className="flex-1 truncate text-left">{item.title}</span>
                <ChevronDown
                    aria-hidden="true"
                    className={cn(
                        "size-3.5 shrink-0 transition-transform duration-200",
                        open ? "rotate-180 text-sidebar-accent" : "text-sidebar-foreground/40",
                    )}
                />
            </Button>
            </CollapsibleTrigger>
            <CollapsibleContent>
                <div className="ml-3 mt-1 space-y-0.5 border-l border-white/10 pl-2">
                    <NavItems items={item.items ?? []} pathname={pathname} depth={depth + 1} onNavigate={onNavigate} />
                </div>
            </CollapsibleContent>
        </Collapsible>
    );
}

function NavItems({
    items,
    pathname,
    depth,
    onNavigate,
    collapsed,
}: {
    items: SidebarItemConfig[];
    pathname: string;
    depth: number;
    onNavigate?: () => void;
    collapsed?: boolean;
}) {
    return (
        <>
            {items.map((item, idx) => {
                if (item.label) {
                    return (
                        <span
                            key={`label-${idx}`}
                            className="block px-3 pb-1 pt-3 text-[10px] font-extrabold uppercase tracking-[0.15em] text-sidebar-foreground/55"
                        >
                            {item.label}
                        </span>
                    );
                }
                if (item.items?.length) {
                    return (
                        <BranchItem
                            key={item.title ?? idx}
                            item={item}
                            pathname={pathname}
                            depth={depth}
                            onNavigate={onNavigate}
                            collapsed={collapsed}
                        />
                    );
                }
                return (
                    <LeafItem
                        key={item.title ?? idx}
                        item={item}
                        pathname={pathname}
                        depth={depth}
                        onNavigate={onNavigate}
                        collapsed={collapsed}
                    />
                );
            })}
        </>
    );
}

export function SidebarNav({
    onNavigate,
    collapsed = false,
}: {
    onNavigate?: () => void;
    collapsed?: boolean;
}) {
    const pathname = useRouterState({ select: (s) => s.location.pathname });
    const { sidebarGroups: groups } = useNavigation();
    const { hasAny } = usePermissions();
    // On a failed load the query keeps its last data, so the badge keeps its last value (AC11).
    const { data: counters } = useTicketCounters(hasAny(COUNTER_PERMISSIONS));

    return (
        <CountersContext.Provider value={counters ?? {}}>
        <nav className="flex flex-1 flex-col gap-5 overflow-y-auto px-3 py-5">
            {groups.map((group, idx) => (
                <div key={group.label ?? idx} className="flex flex-col gap-0.5">
                    {!collapsed && group.label && (
                        <span className="px-3 pb-1 text-[10px] font-bold uppercase tracking-[0.2em] text-sidebar-foreground/55">
                            {group.label}
                        </span>
                    )}
                    <NavItems
                        items={group.items}
                        pathname={pathname}
                        depth={0}
                        onNavigate={onNavigate}
                        collapsed={collapsed}
                    />
                </div>
            ))}
        </nav>
        </CountersContext.Provider>
    );
}
