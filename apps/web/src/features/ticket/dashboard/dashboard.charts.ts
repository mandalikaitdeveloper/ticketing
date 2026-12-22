import type { ResponseTicketDashboardWorkloadDTO } from "@ticketing/shared/ticket/dashboard/dashboard.schema";
import type {
    ResponseTicketCategoryCountsDTO, ResponseTicketPriorityCountsDTO, ResponseTicketResolutionTimeDTO,
    ResponseTicketStatusCountsDTO,
} from "@ticketing/shared/ticket/summary/summary.schema";
import { TICKET_PRIORITY_LABELS, TICKET_STATUS_LABELS } from "../ticket.labels";
import { formatAverage } from "./dashboard.utils";

export const NO_PRIORITY_LABEL = "Belum Ditetapkan";

/** One bar row of a chart. `valueText` is the value as text; `hasBar` is false for a value of 0 or no data (BR17). */
export interface ChartRow {
    key: string;
    label: string;
    value: number;
    valueText: string;
    hasBar: boolean;
    /** Only a category row: false shows the "Nonaktif" badge. */
    inactive?: boolean;
}

const countRow = (key: string, label: string, count: number): ChartRow => ({
    key, label, value: count, valueText: String(count), hasBar: count > 0,
});

/** The largest value of a chart; 0 when every value is 0 (BR17). */
export const axisMax = (values: readonly number[]): number => values.reduce((max, value) => Math.max(max, value), 0);

export const statusRows = (dto: ResponseTicketStatusCountsDTO): ChartRow[] =>
    dto.items.map((item) => countRow(item.status, TICKET_STATUS_LABELS[item.status], item.count));

export const priorityRows = (dto: ResponseTicketPriorityCountsDTO): ChartRow[] =>
    dto.items.map((item) => countRow(
        item.priority ?? "none",
        item.priority === null ? NO_PRIORITY_LABEL : TICKET_PRIORITY_LABELS[item.priority],
        item.count,
    ));

export const categoryRows = (dto: ResponseTicketCategoryCountsDTO): ChartRow[] =>
    dto.items.map((item) => ({
        ...countRow(item.category.id, item.category.name, item.count),
        inactive: !item.category.is_active,
    }));

export interface WorkloadRow {
    id: string;
    name: string;
    isItStaff: boolean;
    inTarget: number;
    late: number;
    open: number;
    valueText: string;
}

/** One stacked bar per person, in the order of the answer (BR7, BR18). */
export const workloadRows = (dto: ResponseTicketDashboardWorkloadDTO): WorkloadRow[] =>
    dto.items.map((item) => ({
        id: item.person.id,
        name: item.person.name,
        isItStaff: item.is_it_staff,
        inTarget: item.open_count - item.late_count,
        late: item.late_count,
        open: item.open_count,
        valueText: `${item.open_count} terbuka · ${item.late_count} lewat target`,
    }));

export const resolutionRows = (dto: ResponseTicketResolutionTimeDTO): ChartRow[] =>
    dto.by_priority.map((row) => ({
        key: row.priority,
        label: TICKET_PRIORITY_LABELS[row.priority],
        value: row.average_minutes ?? 0,
        valueText: row.average_minutes === null
            ? formatAverage(null)
            : `${formatAverage(row.average_minutes)} (${row.ticket_count} tiket)`,
        hasBar: row.ticket_count > 0 && row.average_minutes !== null && row.average_minutes > 0,
    }));
