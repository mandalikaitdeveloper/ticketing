import type { Context } from "hono";
import { sendSuccess } from "../../../lib/api.response.js";
import { getValidated } from "../../../lib/validator.js";
import { listFgGrouping } from "./fg-grouping.service.js";
import type { QueryFgGroupingDTO } from "./fg-grouping.schema.js";

// FG Grouping data is private to the signed-in session: no browser or proxy cache keeps a page.
const NO_STORE = "private, no-store";

// A GET writes no activity log (read-only module, BR1).
export const listFgGroupingHandler = async (c: Context) => {
  const query = getValidated<QueryFgGroupingDTO>(c, "query");
  c.header("Cache-Control", NO_STORE);
  return sendSuccess(c, await listFgGrouping(query), 200);
};
