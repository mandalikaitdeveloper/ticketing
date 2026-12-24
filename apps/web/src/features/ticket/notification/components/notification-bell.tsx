import { useState } from "react";
import { Bell } from "lucide-react";
import { useNavigate } from "@tanstack/react-router";
import type { ResponseNotificationDTO } from "@ticketing/shared/ticket/notification/notification.schema";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useTooltipFocusReturn } from "@/components/ui/use-tooltip-focus-return";
import { notificationHref } from "../notification.labels";
import { useActionNotificationRead, useActionNotificationSeen, useNotifications } from "../use.notification";
import { NotificationPanel } from "./notification-panel";

const COUNT_CAP = 99;

/** Bell of the top bar with the notification popover. Render it only for a person who holds `notificationRead`. */
export function NotificationBell() {
    const [open, setOpen] = useState(false);
    const tip = useTooltipFocusReturn();
    const navigate = useNavigate();
    const { items, unseenCount, isLoading, isError, hasData, refetch } = useNotifications();
    const seen = useActionNotificationSeen();
    const read = useActionNotificationRead();

    const countLabel = unseenCount > COUNT_CAP ? `${COUNT_CAP}+` : String(unseenCount);
    const label = unseenCount > 0 ? `Notifikasi, ${countLabel} belum dilihat` : "Notifikasi";

    // Refetch first: the panel must show the list that the seen id comes from (AC30).
    const markSeenOnOpen = async () => {
        const fresh = (await refetch()).data;
        const list = fresh?.items ?? items;
        const count = fresh?.unseen_count ?? unseenCount;
        if (count === 0 || list.length === 0) return;
        seen.mutate({ up_to_id: Math.max(...list.map((item) => item.id)) });
    };

    const handleOpenChange = (next: boolean) => {
        setOpen(next);
        if (next) void markSeenOnOpen();
    };

    const handleSelect = async (item: ResponseNotificationDTO) => {
        if (item.read_at === null) {
            // A failed read still opens the link: the next poll shows the true state (ui.md → Notification panel).
            await read.mutateAsync(item.id).catch(() => undefined);
        }
        void navigate({ to: notificationHref(item) });
        setOpen(false);
    };

    return (
        <Popover open={open} onOpenChange={handleOpenChange}>
            <Tooltip {...tip.tooltipProps}>
                <TooltipTrigger asChild {...tip.triggerProps}>
                    <PopoverTrigger asChild>
                        <Button variant="ghost" size="icon" aria-label={label} className="relative size-11 text-muted-foreground hover:text-foreground lg:size-9">
                            <Bell className="size-4.5" aria-hidden="true" />
                            {unseenCount > 0 && (
                                <span
                                    aria-hidden="true"
                                    className="absolute -right-0.5 -top-0.5 grid min-w-4 place-items-center rounded-full bg-destructive px-1 text-[10px] font-bold leading-4 text-destructive-foreground"
                                >
                                    {countLabel}
                                </span>
                            )}
                        </Button>
                    </PopoverTrigger>
                </TooltipTrigger>
                <TooltipContent>Notifikasi</TooltipContent>
            </Tooltip>
            <PopoverContent align="end" className="w-[min(22.5rem,calc(100vw-2rem))] p-0" onCloseAutoFocus={tip.markFocusReturn}>
                <NotificationPanel
                    items={items}
                    isLoading={isLoading}
                    showError={isError && !hasData}
                    onRetry={() => void refetch()}
                    onSelect={(item) => void handleSelect(item)}
                />
            </PopoverContent>
        </Popover>
    );
}
