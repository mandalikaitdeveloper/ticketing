import type { ResponseNotificationDTO } from "@ticketing/shared/ticket/notification/notification.schema";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { formatNotificationTime, notificationText } from "../notification.labels";

interface NotificationItemProps {
    item: ResponseNotificationDTO;
    onSelect: (item: ResponseNotificationDTO) => void;
}

/** One panel row. Every text is a React text node: never HTML (BR19). */
export function NotificationItem({ item, onSelect }: NotificationItemProps) {
    const unread = item.read_at === null;
    return (
        <Button
            variant="ghost"
            onClick={() => onSelect(item)}
            className="h-auto w-full items-start justify-start gap-3 whitespace-normal rounded-none px-4 py-3 text-left font-normal"
        >
            <span className="mt-1.5 flex size-2 shrink-0">
                {unread && <span data-testid="unread-dot" aria-hidden="true" className="size-2 rounded-full bg-primary" />}
            </span>
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className={cn("text-sm text-foreground", unread && "font-semibold")}>{notificationText(item)}</span>
                <span className="truncate text-xs text-muted-foreground">{item.ticket.title}</span>
                <span className="text-xs text-muted-foreground">{formatNotificationTime(item.created_at)}</span>
            </span>
        </Button>
    );
}
