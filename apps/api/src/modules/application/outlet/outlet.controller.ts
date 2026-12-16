import type { Context } from "hono";
import { sendSuccess } from "../../../lib/api.response.js";
import { getValidated } from "../../../lib/validator.js";
import { getOutlet, listOutlets } from "./outlet.service.js";
import type { ParamOutletDTO, QueryOutletListDTO } from "./outlet.schema.js";

// Outlet data is private to the signed-in session: no browser or proxy cache keeps a page or a detail.
const NO_STORE = "private, no-store";

export const listOutletsHandler = async (c: Context) => {
  const query = getValidated<QueryOutletListDTO>(c, "query");
  c.header("Cache-Control", NO_STORE);
  return sendSuccess(c, await listOutlets(query), 200);
};

export const getOutletHandler = async (c: Context) => {
  const { code } = getValidated<ParamOutletDTO>(c, "param");
  c.header("Cache-Control", NO_STORE);
  return sendSuccess(c, await getOutlet(code), 200);
};
