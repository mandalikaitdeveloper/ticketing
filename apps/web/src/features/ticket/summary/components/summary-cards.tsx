import type {
    ResponseTicketCategoryCountsDTO, ResponseTicketPriorityCountsDTO, ResponseTicketResolutionTimeDTO,
    ResponseTicketStatusCountsDTO,
} from "@ticketing/shared/ticket/summary/summary.schema";
import type { CardQuery } from "./card-shell";
import { CategoryCountCard } from "./category-count-card";
import { PriorityCountCard } from "./priority-count-card";
import { ResolutionTimeCard } from "./resolution-time-card";
import { StatusCountCard } from "./status-count-card";

interface Cards {
    status: CardQuery<ResponseTicketStatusCountsDTO>;
    priority: CardQuery<ResponseTicketPriorityCountsDTO>;
    category: CardQuery<ResponseTicketCategoryCountsDTO>;
    resolution: CardQuery<ResponseTicketResolutionTimeDTO>;
}

/** Four cards: four columns on a wide screen, two on a medium one, stacked on a phone (BR10). */
export function SummaryCards({ cards }: { cards: Cards }) {
    return (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            <StatusCountCard query={cards.status} />
            <PriorityCountCard query={cards.priority} />
            <CategoryCountCard query={cards.category} />
            <ResolutionTimeCard query={cards.resolution} />
        </div>
    );
}
