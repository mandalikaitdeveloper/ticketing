import { ChevronRight, Menu, Shield, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { useAuthQuery } from "@/features/auth/use.auth";
import { initialsOf, roleDisplayName } from "@/features/auth/auth-display";
import { brand } from "@/lib/brand";
import { Can } from "@/components/auth/can";
import { PERMISSIONS } from "@/shared/permissions";
import { NotificationBell } from "@/features/ticket/notification/components/notification-bell";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useCurrentPageTitle } from "@/components/providers/page-title";
import { UserAvatar } from "./user-avatar";
import { AccountMenuItems } from "./account-menu-items";
import { LogoutMenuItem } from "./logout-menu-item";
import { NavigationProgress } from "@/components/route-pending";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useTooltipFocusReturn } from "@/components/ui/use-tooltip-focus-return";

interface TopbarProps {
    onMenuClick?: () => void;
    onToggleSidebar?: () => void;
    sidebarCollapsed?: boolean;
}

export function Topbar({ onMenuClick, onToggleSidebar, sidebarCollapsed = false }: TopbarProps) {
    const { user } = useAuthQuery();
    const title = useCurrentPageTitle();

    const initials = initialsOf(user?.name);
    const tip = useTooltipFocusReturn();

    return (
        <header className="relative flex h-14 shrink-0 items-center justify-between gap-3 border-b border-border bg-background/80 px-4 backdrop-blur-sm md:px-6">
            <div className="flex min-w-0 items-center gap-2">
                <Tooltip>
                <TooltipTrigger asChild>
                <Button variant="ghost" size="icon"
                    onClick={onMenuClick}
                    className="size-11 shrink-0 text-muted-foreground hover:text-foreground lg:hidden"
                    aria-label="Buka menu navigasi"
                >
                    <Menu aria-hidden="true" className="size-4.5" />
                </Button>
                </TooltipTrigger>
                <TooltipContent>Buka menu navigasi</TooltipContent>
                </Tooltip>

                {onToggleSidebar && (
                    <Tooltip>
                    <TooltipTrigger asChild>
                    <Button variant="ghost" size="icon"
                        onClick={onToggleSidebar}
                        className="hidden size-9 shrink-0 text-muted-foreground hover:text-foreground lg:inline-flex"
                        aria-label={sidebarCollapsed ? "Perluas sidebar" : "Ciutkan sidebar"}
                    >
                        {sidebarCollapsed ? (
                            <PanelLeftOpen aria-hidden="true" className="size-4.5" />
                        ) : (
                            <PanelLeftClose aria-hidden="true" className="size-4.5" />
                        )}
                    </Button>
                    </TooltipTrigger>
                    <TooltipContent>{sidebarCollapsed ? "Perluas sidebar (⌘B / Ctrl+B)" : "Ciutkan sidebar (⌘B / Ctrl+B)"}</TooltipContent>
                    </Tooltip>
                )}

                <nav className="flex min-w-0 items-center gap-1.5 text-sm" aria-label="Jejak halaman">
                    <span className="hidden text-muted-foreground sm:inline">{brand.name}</span>
                    <ChevronRight className="hidden size-3.5 text-muted-foreground/50 sm:inline" />
                    <span className="truncate font-semibold tracking-tight text-foreground">{title}</span>
                </nav>
            </div>

            <div className="flex shrink-0 items-center gap-2">
                <Can anyOf={[PERMISSIONS.ticketing.notificationRead]}>
                    <NotificationBell />
                </Can>
                <DropdownMenu>
                    <Tooltip {...tip.tooltipProps}>
                    <TooltipTrigger asChild {...tip.triggerProps}>
                    <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon"
                            className="size-11 rounded-full bg-secondary text-xs font-bold text-secondary-foreground lg:size-8"
                            aria-label="Akun"
                        >
                            <UserAvatar initials={initials} className="size-8" fallbackClassName="bg-transparent" />
                        </Button>
                    </DropdownMenuTrigger>
                    </TooltipTrigger>
                    <TooltipContent>Akun</TooltipContent>
                    </Tooltip>
                    <DropdownMenuContent align="end" className="w-52" onCloseAutoFocus={tip.markFocusReturn}>
                        <DropdownMenuLabel className="font-normal">
                            <div className="flex flex-col space-y-1">
                                <p className="text-sm font-semibold leading-none">
                                    {user?.name}
                                </p>
                                <p className="text-xs leading-none text-muted-foreground">
                                    {user?.email}
                                </p>
                                <div className="mt-1 flex items-center gap-1">
                                    <Shield aria-hidden="true" className="size-3 text-muted-foreground" />
                                    <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                                        {roleDisplayName(user)}
                                    </span>
                                </div>
                            </div>
                        </DropdownMenuLabel>
                        <DropdownMenuSeparator />
                        <AccountMenuItems />
                        <DropdownMenuSeparator />
                        <LogoutMenuItem />
                    </DropdownMenuContent>
                </DropdownMenu>
            </div>
            <NavigationProgress />
        </header>
    );
}
