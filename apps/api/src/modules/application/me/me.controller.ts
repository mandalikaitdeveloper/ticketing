import type { Context } from "hono";
import { sendSuccess } from "../../../lib/api.response.js";
import * as meService from "./me.service.js";
import type { RequestUser } from "../../../types/index.js";

export async function getSessionHandler(c: Context) {
    return sendSuccess(c, await meService.getSessionIdentity(c.get("user") as RequestUser), 200);
}
