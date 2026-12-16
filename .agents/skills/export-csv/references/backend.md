# Export CSV — Backend

Rules: S01, S02, S06, S15, S18, H05, D04, D05, D09, D10, C05, A04.
Example dataset: the `replenishment-plan` list (UI: "Rencana Replenishment"). Ticketing has no such
module yet and no export code: No Ticketing reference yet; follow the template. For the module layout
and the list query, copy `apps/api/src/modules/application/activity-log/`. `csvResponse` exists in
`apps/api/src/lib/api.response.ts`.

A synchronous export runs in the request: count, read, render, return a file. A large or slow
export that must run in the background is a job (`backend-jobs` → long-running).

## Route

```ts
replenishmentPlanRoute.post("/report/csv",
    requirePerm("ticketing:replenishment-plan:read"),                     // or the module *:export key
    bodyLimit({ maxSize: REPORT_MAX_BODY_BYTES, onError: () => { throw new PayloadTooLargeError("Report body exceeds 16 MiB."); } }),
    validate("json", RequestReplenishmentPlanReportSchema),
    reportCsvHandler,
);
replenishmentPlanRoute.post("/report/print", /* same middleware */ reportPrintHandler);
```

- Register both before any `/:slug` route.
- New code uses `requirePerm(PERMISSIONS.<group>.<key>)` from `@ticketing/shared/rbac/permissions`.
- Use a dedicated `*:export` key when the business wants CSV separate from screen read
  (example: `ticketing:replenishment-plan:export`). Print keeps the read key.

## Controller

```ts
export const reportCsvHandler = async (c: Context) => {
    const request = getValidated<RequestReplenishmentPlanReportDTO>(c, "json");
    const data = await replenishmentPlanService.reportCsv(request);
    await logActivity(c, "CREATE", `Report replenishment plan: csv, scope=${request.scope}, columns=${request.columns?.length ?? "default"}`);
    return csvResponse(data, "replenishment-plan-report.csv");          // src/lib/api.response.ts
};
```

`csvResponse` sets status 200, `Content-Type: text/csv; charset=utf-8`, and
`Content-Disposition: attachment; filename="…"` (H05). Log metadata only, never row data.
The print handler logs `…: print, …` and returns `sendSuccess(c, data, 200)`.

## Service: rows

```ts
export const reportRows = async (request: Request<X>ReportDTO): Promise<Response<X>ReportDTO> =>
    prisma.$transaction(async (tx) => {
        await tx.$executeRaw`SET TRANSACTION READ ONLY`;
        // one where builder for list, export, and print, so they never disagree
        // SELECTED: split ids into batches of 1,000 (C05); count per batch; sum
        // assertReportSize(total)                      src/lib/table-report.ts → 400 above 50,000
        // SELECTED and total !== ids.length → assertSelectedMembership → 409
        // read rows per batch; order with a whitelisted column + id tie-break (D05)
        // trim each row to the allowed column keys; reject an empty column set (400)
        return { title, columns, rows, total: rows.length };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead, maxWait: 10_000, timeout: 120_000 });
```

- Check `count()` before you read rows. Never read 200,000 rows and then refuse (S18).
- One snapshot: the count and the rows run in the same read-only `RepeatableRead` transaction.
- Raw SQL only through `Prisma.sql` / `Prisma.join` / `ANY(${ids}::text[])` (D04).
- Strip columns the actor may not read (for example, strip a cost column when the actor lacks
  its read key).

## Service: CSV writer (standard)

```ts
export const reportCsv = async (request: Request<X>ReportDTO): Promise<Buffer> => {
    const report = await reportRows(request);
    const escape = (value: string | number | boolean | null): string => {
        const text = value === null ? "" : String(value);
        const safe = typeof value === "string" && /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;   // S18
        return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
    };
    const lines = [
        report.columns.map((column) => escape(column.label)).join(","),
        ...report.rows.map((row) => report.columns.map((column) => escape(row[column.key] ?? null)).join(",")),
    ];
    return Buffer.from(`﻿${lines.join("\r\n")}\r\n`, "utf8");           // BOM + CRLF
};
```

- Numbers stay numbers, so a negative amount is not escaped.
- Round-trip escaping: when the file must re-import a text cell that starts with `=`, `+`,
  `-`, or `@`, use a reversible marker in the shared contract (for example an
  `encodeCsvText` / `decodeCsvText` pair with a fixed prefix). The plain `'` prefix does not
  round-trip. No Ticketing reference yet; follow the template.
- The writer is copied into each service today. No shared `src/lib/` CSV writer exists. Adding
  one is a `src/lib/` change (single-writer file, flow §6.3).

## Header round trip (critical)

An exported file must re-import without renamed columns. Export headers are **case-exact and
space-exact** copies of the import header constants.

```ts
// packages/shared/src/demand-forecast/import/import.schema.ts — single source (example: no module yet)
export const DEMAND_FORECAST_IMPORT_HEADERS = { sku: "SKU", distribution_center: "DISTRIBUTION CENTER", period: "PERIOD", quantity: "QUANTITY" } as const;

// apps/api/.../demand-forecast/import/import.schema.ts — BE-internal display columns
export const DEMAND_FORECAST_EXPORT_DISPLAY_HEADERS = { updated_by: "UPDATED BY", created_at: "CREATED AT", updated_at: "UPDATED AT" } as const;
export const DEMAND_FORECAST_EXPORT_ALL_HEADERS = { ...DEMAND_FORECAST_IMPORT_HEADERS, ...DEMAND_FORECAST_EXPORT_DISPLAY_HEADERS } as const;
```

1. Every import header appears in the export with the same spelling.
2. Name display-only columns (not in the import) in the module `api.md`.
3. Numbers export as raw numbers (`60`, not `"60 unit"`).
4. Enums export as tokens (`DRAFT`, `APPROVED`), never translated labels.
5. Dates export as ISO strings (`toISOString()`).

## Limits

| Limit | Value | Source |
|---|---|---|
| Rows per report | 50,000 | `REPORT_MAX_ROWS` (`@ticketing/shared/report/report.schema`) |
| Selected ids | 50,000 | `createReportRequestSchema` |
| Request body | 16 MiB | `REPORT_MAX_BODY_BYTES` + `bodyLimit` |
| Module constants | 50,000 | None in Ticketing. Do not add one |

New code uses `REPORT_MAX_ROWS` through `assertReportSize`. Do not add a module constant.

## Legacy `GET /export` and `GET /export/print`

Ticketing has no legacy export endpoints. Do not add any. Every new export uses `POST /report/csv` and
`POST /report/print`, and every `/report/csv` handler calls `logActivity` (S18).

## Rate limit (S15)

S15 asks for a rate limit on export endpoints. No report or export route exists yet
(`rateLimiter` in `src/middleware/rate.limit.ts` is the primitive). Add `rateLimiter({ namespace: "<x>-report", … })` to a new report route, or record the
gap in the plan.
