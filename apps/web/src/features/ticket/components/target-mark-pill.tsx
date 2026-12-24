import type { TICKET_TARGET_MARK } from "@ticketing/shared/ticket/ticket.schema";
import { Badge } from "@/components/ui/badge";
import { TICKET_TARGET_MARK_LABELS } from "../ticket.labels";

const color: Record<(typeof TICKET_TARGET_MARK)[number], string> = {
    overdue: "border-destructive/25 bg-destructive/10 text-destructive-text",
    on_time: "border-success/25 bg-success/10 text-success",
};

/** The mark the server computes at the read ("Lewat target" or "Tepat waktu"). It renders nothing for a null mark (BR24). */
export function TargetMarkPill({ mark }: { mark: (typeof TICKET_TARGET_MARK)[number] | null }) {
    return mark ? <Badge variant="outline" className={color[mark]}>{TICKET_TARGET_MARK_LABELS[mark]}</Badge> : null;
}
