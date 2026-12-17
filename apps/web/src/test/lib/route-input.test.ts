import { describe, expect, it } from "vitest";
import { isNotFound } from "@tanstack/react-router";
import { z } from "zod";
import { QueryTicketSchema, ParamTicketSchema } from "@ticketing/shared/ticket/ticket.schema";
import { QueryTicketAssignmentSchema } from "@ticketing/shared/ticket/ticket.schema";
import { QueryTicketWorklistSchema } from "@ticketing/shared/ticket/work/work.schema";
import { QueryActivityLogSchema } from "@ticketing/shared/activity-log/activity-log.schema";
import { QueryDepartmentSchema } from "@ticketing/shared/department/department.schema";
import { QueryHolidayListSchema } from "@ticketing/shared/holiday/holiday.schema";
import { QueryIntegrationClientSchema } from "@ticketing/shared/integration/client/client.schema";
import { CategorySearchSchema } from "@/features/category/category.labels";
import { paramsOrNotFound, searchOrDefaults } from "@/lib/route-input";

const Schema = z.object({ page: z.number().int().min(1).default(1), take: z.number().int().max(100).default(25), q: z.string().optional() });

describe("searchOrDefaults", () => {
    it("returns the parsed search when it is valid", () => {
        expect(searchOrDefaults(Schema, { page: 3, q: "vpn" })).toEqual({ page: 3, take: 25, q: "vpn" });
    });

    it("drops only the invalid keys and keeps the valid ones", () => {
        expect(searchOrDefaults(Schema, { page: 0, take: 50, q: "vpn" })).toEqual({ page: 1, take: 50, q: "vpn" });
    });

    it("falls back to the defaults for a wrong type, a plain value, or a non-object search", () => {
        expect(searchOrDefaults(Schema, { page: "abc", take: 1000 })).toEqual({ page: 1, take: 25 });
        expect(searchOrDefaults(Schema, { q: 4 })).toEqual({ page: 1, take: 25 });
        expect(searchOrDefaults(Schema, "oops")).toEqual({ page: 1, take: 25 });
        expect(searchOrDefaults(Schema, undefined)).toEqual({ page: 1, take: 25 });
    });

    it("drops an unknown key that a strict schema refuses and keeps the rest", () => {
        expect(searchOrDefaults(Schema.strict(), { page: 2, hack: "1" })).toEqual({ page: 2, take: 25 });
    });

    it("never throws for the bad URLs of the browser QA (F3) on the real route schemas", () => {
        const bad = [{ page: 0 }, { take: 1000 }, { take: "abc" }, { status: "hack" }, { page: [1, 2] }, { search: 4 }, { tab: "close" }];
        const schemas = [
            QueryTicketSchema, QueryTicketAssignmentSchema, QueryTicketWorklistSchema, QueryActivityLogSchema,
            QueryDepartmentSchema, QueryHolidayListSchema, QueryIntegrationClientSchema, CategorySearchSchema,
        ];
        for (const schema of schemas) {
            expect(() => schema.parse({}), "the schema must open with no search").not.toThrow();
            for (const search of bad) expect(() => searchOrDefaults(schema, search)).not.toThrow();
        }
    });
});

describe("paramsOrNotFound", () => {
    it("returns the parsed params", () => {
        expect(paramsOrNotFound(ParamTicketSchema, { number: "12" })).toEqual({ number: 12 });
    });

    it.each(["abc", "0", "1e3", "-1", ""])("throws notFound() for the ticket number %j", (number) => {
        let thrown: unknown;
        try { paramsOrNotFound(ParamTicketSchema, { number }); } catch (error) { thrown = error; }
        expect(isNotFound(thrown)).toBe(true);
    });
});
