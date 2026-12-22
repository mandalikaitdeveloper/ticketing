import { describe, expect, it } from "vitest";
import type {
    ResponseTicketCategoryCountsDTO, ResponseTicketPriorityCountsDTO, ResponseTicketResolutionTimeDTO,
    ResponseTicketStatusCountsDTO,
} from "@ticketing/shared/ticket/summary/summary.schema";
import type { ResponseTicketDashboardWorkloadDTO } from "@ticketing/shared/ticket/dashboard/dashboard.schema";
import {
    axisMax, categoryRows, priorityRows, resolutionRows, statusRows, workloadRows,
} from "@/features/ticket/dashboard/dashboard.charts";

const generated_at = new Date("2027-01-18T03:00:00Z");
const STATUSES = ["new", "in_progress", "waiting_requester", "resolved", "closed", "rejected", "cancelled"] as const;
const statusCounts = (counts: number[]): ResponseTicketStatusCountsDTO => ({
    total: counts.reduce((sum, count) => sum + count, 0), generated_at,
    items: STATUSES.map((status, index) => ({ status, count: counts[index]! })),
});

describe("status rows (AC30, AC31)", () => {
    it("keeps the answer order, the labels, and the number as text; the axis ends at the largest count (AC30)", () => {
        const rows = statusRows(statusCounts([7, 11, 3, 6, 7, 2, 1]));
        expect(rows.map((row) => [row.label, row.value, row.valueText, row.hasBar])).toEqual([
            ["Baru", 7, "7", true], ["Diproses", 11, "11", true], ["Menunggu Pemohon", 3, "3", true],
            ["Selesai", 6, "6", true], ["Ditutup", 7, "7", true], ["Ditolak", 2, "2", true], ["Dibatalkan", 1, "1", true],
        ]);
        expect(axisMax(rows.map((row) => row.value))).toBe(11);
    });

    it("shows 7 labels with the text 0, no bar, and axis 0 when every count is 0 (AC31)", () => {
        const rows = statusRows(statusCounts([0, 0, 0, 0, 0, 0, 0]));
        expect(rows.map((row) => row.label)).toEqual([
            "Baru", "Diproses", "Menunggu Pemohon", "Selesai", "Ditutup", "Ditolak", "Dibatalkan",
        ]);
        expect(rows.every((row) => row.valueText === "0" && !row.hasBar)).toBe(true);
        expect(axisMax(rows.map((row) => row.value))).toBe(0);
    });
});

describe("priority rows", () => {
    it("labels a null priority as Belum Ditetapkan", () => {
        const dto: ResponseTicketPriorityCountsDTO = {
            total: 9, generated_at,
            items: [{ priority: "high", count: 3 }, { priority: "low", count: 2 }, { priority: null, count: 4 }],
        };
        expect(priorityRows(dto).map((row) => [row.key, row.label, row.valueText])).toEqual([
            ["high", "Tinggi", "3"], ["low", "Rendah", "2"], ["none", "Belum Ditetapkan", "4"],
        ]);
    });
});

describe("category rows", () => {
    it("keeps the active flag for the Nonaktif badge and draws no bar at 0", () => {
        const dto: ResponseTicketCategoryCountsDTO = {
            total: 5, generated_at,
            items: [
                { category: { id: "c1", name: "Jaringan", is_active: true }, count: 4 },
                { category: { id: "c2", name: "Printer lama", is_active: false }, count: 1 },
                { category: { id: "c3", name: "Kosong", is_active: true }, count: 0 },
            ],
        };
        expect(categoryRows(dto).map((row) => [row.key, row.label, row.inactive, row.hasBar])).toEqual([
            ["c1", "Jaringan", false, true], ["c2", "Printer lama", true, true], ["c3", "Kosong", false, false],
        ]);
    });
});

describe("workload rows (AC33)", () => {
    it("splits open into in-target and late, keeps the answer order, and writes both parts as text", () => {
        const dto: ResponseTicketDashboardWorkloadDTO = {
            generated_at,
            items: [
                { person: { id: "d-1", name: "Dimas" }, is_it_staff: true, open_count: 6, late_count: 4 },
                { person: { id: "b-1", name: "Budi" }, is_it_staff: false, open_count: 6, late_count: 0 },
            ],
        };
        expect(workloadRows(dto)).toEqual([
            { id: "d-1", name: "Dimas", isItStaff: true, inTarget: 2, late: 4, open: 6, valueText: "6 terbuka · 4 lewat target" },
            { id: "b-1", name: "Budi", isItStaff: false, inTarget: 6, late: 0, open: 6, valueText: "6 terbuka · 0 lewat target" },
        ]);
    });
});

describe("resolution rows (AC32)", () => {
    it("shows Belum ada data and no bar when a priority has no resolved ticket", () => {
        const dto: ResponseTicketResolutionTimeDTO = {
            generated_at, period_start: new Date("2027-01-01T00:00:00Z"),
            overall: { average_minutes: 260, ticket_count: 3 },
            by_priority: [
                { priority: "high", average_minutes: 240, ticket_count: 1 },
                { priority: "medium", average_minutes: 3000, ticket_count: 2 },
                { priority: "low", average_minutes: null, ticket_count: 0 },
            ],
        };
        expect(resolutionRows(dto)).toEqual([
            { key: "high", label: "Tinggi", value: 240, valueText: "4 jam (1 tiket)", hasBar: true },
            { key: "medium", label: "Sedang", value: 3000, valueText: "2 hari 2 jam (2 tiket)", hasBar: true },
            { key: "low", label: "Rendah", value: 0, valueText: "Belum ada data", hasBar: false },
        ]);
    });

    it("gives the slowest priority the largest value, so its bar fills the axis (BR17)", () => {
        const dto: ResponseTicketResolutionTimeDTO = {
            generated_at, period_start: new Date("2027-01-01T00:00:00Z"),
            overall: { average_minutes: 900, ticket_count: 12 },
            by_priority: [
                { priority: "high", average_minutes: 360, ticket_count: 3 },
                { priority: "medium", average_minutes: 1200, ticket_count: 6 },
                { priority: "low", average_minutes: 3000, ticket_count: 3 },
            ],
        };
        const rows = resolutionRows(dto);
        expect(axisMax(rows.map((row) => row.value))).toBe(3000);
        expect(rows.find((row) => row.value === 3000)?.label).toBe("Rendah");
        expect(rows.map((row) => row.valueText)).toEqual(["6 jam (3 tiket)", "20 jam (6 tiket)", "2 hari 2 jam (3 tiket)"]);
    });
});
