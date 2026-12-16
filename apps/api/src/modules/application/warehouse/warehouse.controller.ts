import type { Context } from "hono";
import { sendSuccess } from "../../../lib/api.response.js";
import { getValidated } from "../../../lib/validator.js";
import { getWarehouse, listWarehouses } from "./warehouse.service.js";
import type { ParamWarehouseDTO, QueryWarehouseListDTO } from "./warehouse.schema.js";

// Warehouse data is private to the signed-in session: no browser or proxy cache keeps a page or a detail.
const NO_STORE = "private, no-store";

export const listWarehousesHandler = async (c: Context) => {
  const query = getValidated<QueryWarehouseListDTO>(c, "query");
  c.header("Cache-Control", NO_STORE);
  return sendSuccess(c, await listWarehouses(query), 200);
};

export const getWarehouseHandler = async (c: Context) => {
  const { slug } = getValidated<ParamWarehouseDTO>(c, "param");
  c.header("Cache-Control", NO_STORE);
  return sendSuccess(c, await getWarehouse(slug), 200);
};
