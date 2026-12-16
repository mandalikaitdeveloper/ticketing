import { ErpFailure, readErp, type ErpReadOptions } from "../../../lib/erp-integration-client.js";
import {
  ResponseFgGroupingListSchema,
  UpstreamFgGroupingResponseSchema,
  type QueryFgGroupingDTO,
  type ResponseFgGroupingListDTO,
} from "./fg-grouping.schema.js";

// Fixed upstream path. No caller input becomes part of the path.
const LIST_PATH = "/api/integration/v1/forecast-groups";

// BR14: ERP stops adding members at 5,000 per page. A body above it breaks the contract.
const PAGE_MEMBERS_MAX = 5000;
// BR14: ERP also stops at 3 MiB of members, each measured as the UTF-8 bytes of its JSON.
const PAGE_MEMBERS_BYTES_MAX = 3 * 1024 * 1024;

/** Bounds of one ERP request (S22, S23). Mutable so a test can shorten them; production keeps the defaults. */
export const fgGroupingLimits = {
  timeoutMs: 5000,
  // ERP stops the members at 3 MiB per page; 100 section headers add about 80 KiB.
  maxBodyBytes: 4 * 1024 * 1024,
};

// The read shares the client of src/lib: config check, time budget, body cap, and error mapping.
const fgGroupingRead = {
  limits: fgGroupingLimits,
  unavailable: { code: "ERP_FG_GROUPING_UNAVAILABLE", message: "Data FG Grouping ERP tidak tersedia. Coba lagi nanti" },
  badResponse: { code: "ERP_FG_GROUPING_BAD_RESPONSE", message: "Data FG Grouping ERP mengembalikan respons yang tidak valid" },
  logMessage: "ERP fg grouping read failed",
} satisfies Partial<ErpReadOptions<unknown>>;

// Names the keys one by one: a key that is not listed here never reaches ERP, whatever the caller object holds.
function listParams(query: QueryFgGroupingDTO): Array<readonly [string, string]> {
  const params: Array<readonly [string, string]> = [
    ["page", String(query.page)],
    ["take", String(query.take)],
  ];
  if (query.search !== undefined) params.push(["search", query.search]);
  return params;
}

// The echoed query names its keys one by one, like the ERP request, and drops the absent search.
function echoQuery(query: QueryFgGroupingDTO): QueryFgGroupingDTO {
  return {
    page: query.page,
    take: query.take,
    ...(query.search !== undefined && { search: query.search }),
  };
}

// Measures every `members` array in `data.items` without trusting the shape: the member count first,
// then the serialized bytes only while the count is within budget. A body of another shape measures 0
// here and fails the strict parse right after.
function measureUpstreamMembers(body: unknown): { count: number; bytes: number } {
  const measure = { count: 0, bytes: 0 };
  if (typeof body !== "object" || body === null) return measure;
  const data = (body as { data?: unknown }).data;
  if (typeof data !== "object" || data === null) return measure;
  const items = (data as { items?: unknown }).items;
  if (!Array.isArray(items)) return measure;
  const lists: unknown[][] = [];
  for (const item of items as unknown[]) {
    if (typeof item !== "object" || item === null) continue;
    const members = (item as { members?: unknown }).members;
    if (Array.isArray(members)) {
      lists.push(members);
      measure.count += members.length;
    }
  }
  if (measure.count > PAGE_MEMBERS_MAX) return measure;
  for (const members of lists) {
    for (const member of members) measure.bytes += Buffer.byteLength(JSON.stringify(member) ?? "");
  }
  return measure;
}

// The ERP body must agree with the request and with itself. A section is never dropped or added here:
// a filtered section would make the total false, so any disagreement is a malformed body.
// An out-of-range page is valid: the body has no sections and the real total (BR15).
function mapList(body: unknown, query: QueryFgGroupingDTO): ResponseFgGroupingListDTO {
  // Measure the members on the parsed JSON first, so the strict parse never builds an oversized page (S22).
  const members = measureUpstreamMembers(body);
  if (members.count > PAGE_MEMBERS_MAX) throw new ErpFailure("bad_response", "members_over_budget");
  if (members.bytes > PAGE_MEMBERS_BYTES_MAX) throw new ErpFailure("bad_response", "members_over_byte_budget");

  const upstream = UpstreamFgGroupingResponseSchema.safeParse(body);
  if (!upstream.success) throw new ErpFailure("bad_response", "payload_invalid");
  const { items, total, page, take } = upstream.data.data;
  if (page !== query.page) throw new ErpFailure("bad_response", "page_mismatch");
  if (take !== query.take) throw new ErpFailure("bad_response", "take_mismatch");

  const offset = (page - 1) * take;
  const expectedCount = Math.max(0, Math.min(take, total - offset));
  if (items.length !== expectedCount) throw new ErpFailure("bad_response", "count_mismatch");

  // UNGROUPED is the last section of the whole list (BR8): at most once, last on its page, on the last page.
  const ungroupedAt = items.findIndex((item) => item.kind === "UNGROUPED");
  if (ungroupedAt !== -1 && (ungroupedAt !== items.length - 1 || offset + items.length !== total)) {
    throw new ErpFailure("bad_response", "ungrouped_position");
  }
  const groupIds = items.flatMap((item) => (item.id === null ? [] : [item.id]));
  if (new Set(groupIds).size !== groupIds.length) throw new ErpFailure("bad_response", "duplicate_group");

  const result = ResponseFgGroupingListSchema.safeParse({ items, total, page, take, query: echoQuery(query) });
  if (!result.success) throw new ErpFailure("bad_response", "contract_invalid");
  return result.data;
}

/** Read one offset page of FG groups from ERP on demand. ERP stays the source of truth; nothing is stored. */
export function listFgGrouping(query: QueryFgGroupingDTO): Promise<ResponseFgGroupingListDTO> {
  return readErp({
    ...fgGroupingRead,
    path: LIST_PATH,
    params: listParams(query),
    bodyLimit: fgGroupingLimits.maxBodyBytes,
    map: (body) => mapList(body, query),
  });
}
