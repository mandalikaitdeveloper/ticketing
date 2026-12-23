import type { TicketStatusDTO } from "@ticketing/shared/enums";
import { Badge } from "@/components/ui/badge";
import { TICKET_STATUS_LABELS } from "../ticket.labels";

const color: Record<TicketStatusDTO, string> = {
    new: "border-primary/25 bg-primary/10 text-primary",
    in_progress: "border-primary/25 bg-primary/10 text-primary",
    waiting_requester: "border-warning/25 bg-warning/10 text-warning",
    resolved: "border-success/25 bg-success/10 text-success",
    closed: "border-border bg-muted text-muted-foreground",
    rejected: "border-destructive/25 bg-destructive/10 text-destructive-text",
    cancelled: "border-border bg-muted text-muted-foreground",
};

export function TicketStatusPill({ status }: { status: TicketStatusDTO }) {
    return <Badge variant="outline" className={color[status]}>{TICKET_STATUS_LABELS[status]}</Badge>;
}
