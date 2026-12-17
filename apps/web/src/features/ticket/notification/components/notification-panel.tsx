import type { ResponseNotificationDTO } from "@ticketing/shared/ticket/notification/notification.schema";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { NotificationItem } from "./notification-item";

interface NotificationPanelProps {
    items: ResponseNotificationDTO[];
    isLoading: boolean;
    /** True only when no data exists yet. A failed poll with data keeps the last list (ui.md → Bell). */
    showError: boolean;
    onRetry: () => void;
    onSelect: (item: ResponseNotificationDTO) => void;
}

const SKELETON_ROWS = [0, 1, 2];

function PanelBody({ items, isLoading, showError, onRetry, onSelect }: NotificationPanelProps) {
    if (isLoading) {
        return (
            <div className="flex flex-col gap-3 p-4">
                {SKELETON_ROWS.map((row) => (
                    <div key={row} data-slot="skeleton-row" className="flex flex-col gap-1.5">
                        <Skeleton className="h-4 w-3/4" />
                        <Skeleton className="h-3 w-1/2" />
                    </div>
                ))}
            </div>
        );
    }
    if (showError) {
        return (
            <div className="flex flex-col items-start gap-3 p-4">
                <Alert variant="destructive">
                    <AlertDescription>Notifikasi gagal dimuat. Coba lagi beberapa saat lagi.</AlertDescription>
                </Alert>
                <Button variant="outline" size="sm" onClick={onRetry}>Coba Lagi</Button>
            </div>
        );
    }
    if (items.length === 0) {
        return (
            <div className="flex flex-col gap-1 p-6 text-center">
                <p className="text-sm font-semibold text-foreground">Belum ada notifikasi</p>
                <p className="text-xs text-muted-foreground">Kejadian baru pada tiket Anda tampil di sini.</p>
            </div>
        );
    }
    return (
        <div className="flex flex-col divide-y divide-border">
            {items.map((item) => (
                <NotificationItem key={item.id} item={item} onSelect={onSelect} />
            ))}
        </div>
    );
}

export function NotificationPanel(props: NotificationPanelProps) {
    return (
        <div className="flex flex-col">
            <h2 className="border-b border-border px-4 py-3 text-sm font-semibold text-foreground">Notifikasi</h2>
            <div className="max-h-[min(28rem,70vh)] overflow-y-auto">
                <PanelBody {...props} />
            </div>
        </div>
    );
}
