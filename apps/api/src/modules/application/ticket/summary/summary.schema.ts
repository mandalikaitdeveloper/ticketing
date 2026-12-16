export * from "@ticketing/shared/ticket/summary/summary.schema";
// The four cards reuse the S12 query schema: a strict empty object (api.md → Request and answer shapes).
export { QueryTicketDashboardSchema, type QueryTicketDashboardDTO } from "@ticketing/shared/ticket/dashboard/dashboard.schema";
