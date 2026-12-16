import { ErpFailure, readErp, type ErpReadOptions } from "../../../lib/erp-integration-client.js";
import {
  ResponseFinishedGoodsFilterOptionsSchema,
  ResponseFinishedGoodsListSchema,
  UpstreamFinishedGoodsFilterOptionsResponseSchema,
  UpstreamFinishedGoodsListResponseSchema,
  type QueryFinishedGoodsListDTO,
  type ResponseFinishedGoodsFilterOptionsDTO,
  type ResponseFinishedGoodsListDTO,
} from "./finished-goods.schema.js";

// Fixed upstream paths. The base URL is a server-only origin; no client value reaches the path or host.
const PAGE_PATH = "/api/integration/v1/catalog/finished-goods/page";
const FILTER_OPTIONS_PATH = "/api/integration/v1/catalog/finished-goods/filter-options";

/** Bounds of one ERP request (S22, S23). Mutable so a test can shorten them; production keeps the defaults. */
export const catalogLimits = {
  timeoutMs: 5000,
  // Filter options: at most 500 categories and 500 sizes.
  maxBodyBytes: 1024 * 1024,
  // Page: 500 valid projected rows can reach 1,253,961 bytes through JSON escapes, so the page read gets 2 MiB.
  maxPageBodyBytes: 2 * 1024 * 1024,
};

// Both reads share the client of src/lib: config check, time budget, body cap, and error mapping.
const catalogRead = {
  limits: catalogLimits,
  unavailable: { code: "ERP_CATALOG_UNAVAILABLE", message: "Katalog produk ERP tidak tersedia. Coba lagi nanti" },
  badResponse: { code: "ERP_CATALOG_BAD_RESPONSE", message: "Katalog produk ERP mengembalikan respons yang tidak valid" },
  logMessage: "ERP catalog read failed",
} satisfies Partial<ErpReadOptions<unknown>>;

// Names the keys one by one: a key that is not listed here never reaches ERP, whatever the caller object holds.
function pageParams(query: QueryFinishedGoodsListDTO): Array<readonly [string, string]> {
  const params: Array<readonly [string, string]> = [
    ["page", String(query.page)],
    ["take", String(query.take)],
  ];
  if (query.search !== undefined) params.push(["search", query.search]);
  if (query.category_slug !== undefined) params.push(["category_slug", query.category_slug]);
  if (query.size !== undefined) params.push(["size", String(query.size)]);
  if (query.status !== undefined) params.push(["status", query.status]);
  if (query.gender !== undefined) params.push(["gender", query.gender]);
  return params;
}

// The echoed query names its keys one by one, like the ERP request, and drops the absent filters.
function echoQuery(query: QueryFinishedGoodsListDTO): QueryFinishedGoodsListDTO {
  return {
    page: query.page,
    take: query.take,
    ...(query.search !== undefined && { search: query.search }),
    ...(query.category_slug !== undefined && { category_slug: query.category_slug }),
    ...(query.size !== undefined && { size: query.size }),
    ...(query.status !== undefined && { status: query.status }),
    ...(query.gender !== undefined && { gender: query.gender }),
  };
}

// The ERP body must agree with the request and with itself. A row is never dropped or added here:
// a filtered row would make the total false, so any disagreement is a malformed body.
function mapList(body: unknown, query: QueryFinishedGoodsListDTO): ResponseFinishedGoodsListDTO {
  const upstream = UpstreamFinishedGoodsListResponseSchema.safeParse(body);
  if (!upstream.success) throw new ErpFailure("bad_response", "payload_invalid");
  const { items, total, page, take } = upstream.data.data;
  if (page !== query.page) throw new ErpFailure("bad_response", "page_mismatch");
  if (take !== query.take) throw new ErpFailure("bad_response", "take_mismatch");

  const offset = (page - 1) * take;
  const expectedCount = Math.max(0, Math.min(take, total - offset));
  if (items.length !== expectedCount) throw new ErpFailure("bad_response", "count_mismatch");

  const list = ResponseFinishedGoodsListSchema.safeParse({
    items: items.map(({ slug, code, name, size, unit, gender, is_others, status, category }) => ({
      slug, code, name, size, unit, gender, is_others, status, category,
    })),
    total,
    page,
    take,
    query: echoQuery(query),
  });
  if (!list.success) throw new ErpFailure("bad_response", "contract_invalid");
  return list.data;
}

function mapFilterOptions(body: unknown): ResponseFinishedGoodsFilterOptionsDTO {
  const upstream = UpstreamFinishedGoodsFilterOptionsResponseSchema.safeParse(body);
  if (!upstream.success) throw new ErpFailure("bad_response", "payload_invalid");
  const options = ResponseFinishedGoodsFilterOptionsSchema.safeParse(upstream.data.data);
  if (!options.success) throw new ErpFailure("bad_response", "contract_invalid");
  return options.data;
}

/** Read one offset page from ERP on demand. ERP stays the source of truth; nothing is stored. */
export function listFinishedGoods(query: QueryFinishedGoodsListDTO): Promise<ResponseFinishedGoodsListDTO> {
  return readErp({
    ...catalogRead,
    path: PAGE_PATH,
    params: pageParams(query),
    bodyLimit: catalogLimits.maxPageBodyBytes,
    map: (body) => mapList(body, query),
  });
}

/** Read the category and size selector values from ERP. A failure here never touches the list read. */
export function listFinishedGoodsFilterOptions(): Promise<ResponseFinishedGoodsFilterOptionsDTO> {
  return readErp({
    ...catalogRead,
    path: FILTER_OPTIONS_PATH,
    bodyLimit: catalogLimits.maxBodyBytes,
    map: mapFilterOptions,
  });
}
