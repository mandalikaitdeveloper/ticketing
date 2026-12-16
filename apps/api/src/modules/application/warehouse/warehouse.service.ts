import { NotFoundError, ValidationError } from "../../../lib/errors.js";
import { logger } from "../../../lib/logger.js";
import { ErpFailure, readErp, type ErpReadOptions } from "../../../lib/erp-integration-client.js";
import {
  ParamWarehouseSchema,
  ResponseWarehouseDetailSchema,
  ResponseWarehouseListSchema,
  UpstreamWarehouseDetailResponseSchema,
  UpstreamWarehouseListResponseSchema,
  type QueryWarehouseListDTO,
  type ResponseWarehouseDetailDTO,
  type ResponseWarehouseListDTO,
} from "./warehouse.schema.js";

// Fixed upstream path. The base URL is a server-only origin; the slug is the only variable part and is encoded.
const LIST_PATH = "/api/integration/v1/warehouses";

/** Bounds of one ERP request (S22, S23). Mutable so a test can shorten them; production keeps the defaults. */
export const warehouseLimits = {
  timeoutMs: 5000,
  // The list holds at most 500 rows; the detail holds one warehouse and at most 500 outlets.
  maxListBodyBytes: 2 * 1024 * 1024,
  maxDetailBodyBytes: 1024 * 1024,
};

// Both reads share the client of src/lib: config check, time budget, body cap, and error mapping.
const warehouseRead = {
  limits: warehouseLimits,
  unavailable: { code: "ERP_WAREHOUSE_UNAVAILABLE", message: "Data gudang ERP tidak tersedia. Coba lagi nanti" },
  badResponse: { code: "ERP_WAREHOUSE_BAD_RESPONSE", message: "Data gudang ERP mengembalikan respons yang tidak valid" },
  logMessage: "ERP warehouse read failed",
} satisfies Partial<ErpReadOptions<unknown>>;

// Names the keys one by one: a key that is not listed here never reaches ERP, whatever the caller object holds.
function listParams(query: QueryWarehouseListDTO): Array<readonly [string, string]> {
  const params: Array<readonly [string, string]> = [
    ["page", String(query.page)],
    ["take", String(query.take)],
  ];
  if (query.search !== undefined) params.push(["search", query.search]);
  if (query.type !== undefined) params.push(["type", query.type]);
  params.push(["sortBy", query.sortBy], ["sortOrder", query.sortOrder]);
  return params;
}

// The echoed query names its keys one by one, like the ERP request, and drops the absent filters.
function echoQuery(query: QueryWarehouseListDTO): QueryWarehouseListDTO {
  return {
    page: query.page,
    take: query.take,
    ...(query.search !== undefined && { search: query.search }),
    ...(query.type !== undefined && { type: query.type }),
    sortBy: query.sortBy,
    sortOrder: query.sortOrder,
  };
}

// The ERP body must agree with the request and with itself. A row is never dropped or added here:
// a filtered row would make the total false, so any disagreement is a malformed body.
function mapList(body: unknown, query: QueryWarehouseListDTO): ResponseWarehouseListDTO {
  const upstream = UpstreamWarehouseListResponseSchema.safeParse(body);
  if (!upstream.success) throw new ErpFailure("bad_response", "payload_invalid");
  const { items, total, page, take } = upstream.data.data;
  if (page !== query.page) throw new ErpFailure("bad_response", "page_mismatch");
  if (take !== query.take) throw new ErpFailure("bad_response", "take_mismatch");

  const offset = (page - 1) * take;
  const expectedCount = Math.max(0, Math.min(take, total - offset));
  if (items.length !== expectedCount) throw new ErpFailure("bad_response", "count_mismatch");

  const list = ResponseWarehouseListSchema.safeParse({ items, total, page, take, query: echoQuery(query) });
  if (!list.success) throw new ErpFailure("bad_response", "contract_invalid");
  return list.data;
}

// The ERP detail must describe the warehouse that DRP asked for.
function mapDetail(body: unknown, slug: string): ResponseWarehouseDetailDTO {
  const upstream = UpstreamWarehouseDetailResponseSchema.safeParse(body);
  if (!upstream.success) throw new ErpFailure("bad_response", "payload_invalid");
  if (upstream.data.data.slug !== slug) throw new ErpFailure("bad_response", "slug_mismatch");
  const detail = ResponseWarehouseDetailSchema.safeParse(upstream.data.data);
  if (!detail.success) throw new ErpFailure("bad_response", "contract_invalid");
  return detail.data;
}

/** Read one offset page of warehouses from ERP on demand. ERP stays the source of truth; nothing is stored. */
export function listWarehouses(query: QueryWarehouseListDTO): Promise<ResponseWarehouseListDTO> {
  return readErp({
    ...warehouseRead,
    path: LIST_PATH,
    params: listParams(query),
    bodyLimit: warehouseLimits.maxListBodyBytes,
    map: (body) => mapList(body, query),
  });
}

/** Read one warehouse and its outlets from ERP. An ERP 404 is the only upstream answer that becomes a DRP 404. */
export async function getWarehouse(slug: string): Promise<ResponseWarehouseDetailDTO> {
  // The route already checks the slug. The service checks it again: "." and ".." would pass encodeURIComponent
  // and collapse in the URL parser, so the ERP key would read another path. Same 422 as the route.
  const param = ParamWarehouseSchema.safeParse({ slug });
  if (!param.success) throw new ValidationError("Validasi gagal", param.error.issues);

  const result = await readErp({
    ...warehouseRead,
    path: `${LIST_PATH}/${encodeURIComponent(param.data.slug)}`,
    bodyLimit: warehouseLimits.maxDetailBodyBytes,
    allowNotFound: true,
    map: (body) => mapDetail(body, slug),
  });
  if (result.outcome === "not_found") {
    // An ERP build without the route also answers 404. One warn line lets the operator see a spike (F2).
    // Fixed metadata only: no URL, slug, key, or upstream body.
    logger.warn(warehouseRead.logMessage, { reason: "not_found", upstream_status: 404 });
    throw new NotFoundError("Gudang tidak ditemukan", "WAREHOUSE_NOT_FOUND");
  }
  return result.value;
}
