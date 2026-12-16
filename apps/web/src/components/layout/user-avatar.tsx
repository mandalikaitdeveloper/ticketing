import { Avatar, AvatarFallback } from "@/components/ui/avatar";

/** Shell avatar (topbar + sidebar): the initials of the ERP name. Ticketing stores no photo. */
export function UserAvatar({ initials, className, fallbackClassName }: {
    initials: string;
    className?: string;
    fallbackClassName?: string;
}) {
    return (
        <Avatar className={className}>
            <AvatarFallback className={fallbackClassName}>{initials}</AvatarFallback>
        </Avatar>
    );
}
