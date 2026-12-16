export type FinishedGoodsStatusTone = "warning" | "success" | "info" | "destructive" | "secondary";

export type FinishedGoodsStatusLabel = { label: string; tone: FinishedGoodsStatusTone };

// ERP owns the status list and can add values. The key is the raw ERP status, so
// this map is not typed against a shared enum; an unknown status keeps its ERP text.
const KNOWN_STATUS: Record<string, FinishedGoodsStatusLabel> = {
    PENDING: { label: "Pending", tone: "warning" },
    ACTIVE: { label: "Aktif", tone: "success" },
    FAVOURITE: { label: "Favorit", tone: "warning" },
    DISCONTINUE: { label: "Discontinue", tone: "destructive" },
    NEW_LAUNCHING: { label: "New Launching", tone: "info" },
};

/** Label and semantic tone of an ERP status (docs/modules/finished-goods/ui.md → Screen states). */
export function finishedGoodsStatusLabel(status: string): FinishedGoodsStatusLabel {
    return Object.hasOwn(KNOWN_STATUS, status) ? KNOWN_STATUS[status] : { label: status, tone: "secondary" };
}
