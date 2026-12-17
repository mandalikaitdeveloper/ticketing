import type { ResponseTicketCategoryCountsDTO } from "@ticketing/shared/ticket/summary/summary.schema";
import { Badge } from "@/components/ui/badge";
import { CardHeading, CardShell, type CardQuery } from "./card-shell";
import { CountRows } from "./count-rows";

const LABEL = "Jumlah per Kategori";

export function CategoryCountCard({ query }: { query: CardQuery<ResponseTicketCategoryCountsDTO> }) {
    return (
        <CardShell label={LABEL} query={query}>
            {(data) => (
                <>
                    <CardHeading label={LABEL} aside={`Total ${data.total}`} />
                    {data.items.length === 0 ? (
                        <p className="text-sm text-muted-foreground">Belum ada kategori.</p>
                    ) : (
                        <CountRows
                            total={data.total}
                            items={data.items.map((item) => ({
                                key: item.category.id,
                                label: (
                                    <span className="flex items-center gap-2">
                                        <span className="truncate">{item.category.name}</span>
                                        {!item.category.is_active && <Badge variant="secondary">Nonaktif</Badge>}
                                    </span>
                                ),
                                count: item.count,
                            }))}
                        />
                    )}
                </>
            )}
        </CardShell>
    );
}
