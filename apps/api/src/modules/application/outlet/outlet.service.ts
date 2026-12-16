import { NotFoundError, ValidationError } from "../../../lib/errors.js";
import { logger } from "../../../lib/logger.js";
import { ErpFailure, readErp, type ErpReadOptions } from "../../../lib/erp-integration-client.js";
import {
  ParamOutletSchema,
  ResponseOutletDetailSchema,
  ResponseOutletListSchema,
  UpstreamOutletDetailResponseSchema,
  UpstreamOutletListResponseSchema,
  type QueryOutletListDTO,
  type ResponseOutletDetailDTO,
  type ResponseOutletListDTO,
} from "./outlet.schema.js";

// Fixed upstream path. The base URL is a server-only origin; the code is the only variable part and is encoded.
const LIST_PATH = "/api/integration/v1/outlets";

/** Bounds of one ERP request (S22, S23). Mutable so a test can shorten them; production keeps the defaults. */
export const outletLimits = {
  timeoutMs: 5000,
  // The list holds at most 500 rows with at most 100 suppliers each; the detail holds one outlet.
  maxListBodyBytes: 4 * 1024 * 1024,
  maxDetailBodyBytes: 1024 * 1024,
};

// Both reads share the client of src/lib: config check, time budget, body cap, and error mapping.
const outletRead = {
  limits: outletLimits,
  unavailable: { code: "ERP_OUTLET_UNAVAILABLE", message: "Data outlet ERP tidak tersedia. Coba lagi nanti" },
  badResponse: { code: "ERP_OUTLET_BAD_RESPONSE", message: "Data outlet ERP mengembalikan respons yang tidak valid" },
  logMessage: "ERP outlet read failed",
} satisfies Partial<ErpReadOptions<unknown>>;

// Names the keys one by one: a key that is not listed here never reaches ERP, whatever the caller object holds.
function listParams(query: QueryOutletListDTO): Array<readonly [string, string]> {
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
function echoQuery(query: QueryOutletListDTO): QueryOutletListDTO {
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
function mapList(body: unknown, query: QueryOutletListDTO): ResponseOutletListDTO {
  const upstream = UpstreamOutletListResponseSchema.safeParse(body);
  if (!upstream.success) throw new ErpFailure("bad_response", "payload_invalid");
  const { items, total, page, take } = upstream.data.data;
  if (page !== query.page) throw new ErpFailure("bad_response", "page_mismatch");
  if (take !== query.take) throw new ErpFailure("bad_response", "take_mismatch");

  const offset = (page - 1) * take;
  const expectedCount = Math.max(0, Math.min(take, total - offset));
  if (items.length !== expectedCount) throw new ErpFailure("bad_response", "count_mismatch");

  const list = ResponseOutletListSchema.safeParse({ items, total, page, take, query: echoQuery(query) });
  if (!list.success) throw new ErpFailure("bad_response", "contract_invalid");
  return list.data;
}

// The ERP detail must describe the outlet that DRP asked for. The match is exact and case-sensitive (BR9).
function mapDetail(body: unknown, code: string): ResponseOutletDetailDTO {
  const upstream = UpstreamOutletDetailResponseSchema.safeParse(body);
  if (!upstream.success) throw new ErpFailure("bad_response", "payload_invalid");
  if (upstream.data.data.code !== code) throw new ErpFailure("bad_response", "code_mismatch");
  const detail = ResponseOutletDetailSchema.safeParse(upstream.data.data);
  if (!detail.success) throw new ErpFailure("bad_response", "contract_invalid");
  return detail.data;
}

/** Read one offset page of outlets from ERP on demand. ERP stays the source of truth; nothing is stored. */
export function listOutlets(query: QueryOutletListDTO): Promise<ResponseOutletListDTO> {
  return readErp({
    ...outletRead,
    path: LIST_PATH,
    params: listParams(query),
    bodyLimit: outletLimits.maxListBodyBytes,
    map: (body) => mapList(body, query),
  });
}

/** Read one outlet and its suppliers from ERP. An ERP 404 is the only upstream answer that becomes a DRP 404. */
export async function getOutlet(code: string): Promise<ResponseOutletDetailDTO> {
  // The route already checks the code. The service checks it again: "." and ".." would pass encodeURIComponent
  // and collapse in the URL parser, so the ERP key would read another path. Same 422 as the route (AB4).
  const param = ParamOutletSchema.safeParse({ code });
  if (!param.success) throw new ValidationError("Validasi gagal", param.error.issues);

  const result = await readErp({
    ...outletRead,
    // N5: the code is one path segment of the fixed path. A "/" or "%" inside it is encoded.
    path: `${LIST_PATH}/${encodeURIComponent(param.data.code)}`,
    bodyLimit: outletLimits.maxDetailBodyBytes,
    allowNotFound: true,
    map: (body) => mapDetail(body, param.data.code),
  });
  if (result.outcome === "not_found") {
    // An ERP build without the route also answers 404. One warn line lets the operator see a spike.
    // Fixed metadata only: no URL, code, key, or upstream body.
    logger.warn(outletRead.logMessage, { reason: "not_found", upstream_status: 404 });
    throw new NotFoundError("Outlet tidak ditemukan", "OUTLET_NOT_FOUND");
  }
  return result.value;
}
