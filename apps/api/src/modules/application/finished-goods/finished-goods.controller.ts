import type { Context } from "hono";
import { sendSuccess } from "../../../lib/api.response.js";
import { getValidated } from "../../../lib/validator.js";
import { listFinishedGoods, listFinishedGoodsFilterOptions } from "./finished-goods.service.js";
import type { QueryFinishedGoodsListDTO } from "./finished-goods.schema.js";

// The catalog is private to the signed-in session: no browser or proxy cache keeps a page or an option list.
const NO_STORE = "private, no-store";

export const listFinishedGoodsHandler = async (c: Context) => {
  const query = getValidated<QueryFinishedGoodsListDTO>(c, "query");
  c.header("Cache-Control", NO_STORE);
  return sendSuccess(c, await listFinishedGoods(query), 200);
};

export const listFinishedGoodsFilterOptionsHandler = async (c: Context) => {
  c.header("Cache-Control", NO_STORE);
  return sendSuccess(c, await listFinishedGoodsFilterOptions(), 200);
};
